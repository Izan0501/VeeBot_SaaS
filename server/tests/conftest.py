"""Fixtures de integración contra el stack local de Supabase (`supabase start`).

URL y claves salen de `supabase status` y se fuerzan en el entorno del proceso de tests, así que los
tests nunca apuntan a un proyecto en la nube ni escriben claves a disco. Sin stack local, se saltan.
"""
import json
import os
import subprocess
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx
import pytest

from tests.helpers import unique_email

REPO_ROOT = Path(__file__).resolve().parents[2]
LOCAL_DB_PREFIX = "postgresql://postgres:postgres@127.0.0.1:"
QUEUE_TABLES = tuple(
    f"{kind}_{queue}" for kind in ("q", "a") for queue in ("vector_sync", "ai_scoring", "email_outbox", "storage_cleanup")
)


def _local_supabase_status() -> dict[str, Any]:
    try:
        result = subprocess.run(
            ["supabase", "status", "-o", "json"], cwd=REPO_ROOT, capture_output=True, text=True, timeout=60
        )
        return json.loads(result.stdout[result.stdout.index("{"):])
    except (OSError, ValueError, subprocess.SubprocessError):
        return {}


def pytest_configure(config: pytest.Config) -> None:
    status = _local_supabase_status()
    if status.get("DB_URL", "").startswith(LOCAL_DB_PREFIX):
        os.environ.update({
            "SUPABASE_URL": status["API_URL"],
            "SUPABASE_PUBLISHABLE_KEY": status["PUBLISHABLE_KEY"],
            "SUPABASE_SECRET_KEY": status["SECRET_KEY"],
            "DATABASE_URL": status["DB_URL"],
            "VEEBOT_LOCAL_STACK": "1",
        })


def pytest_collection_modifyitems(config: pytest.Config, items: list[pytest.Item]) -> None:
    if os.environ.get("VEEBOT_RUN_MODEL_TESTS") == "1":
        return
    skip_model = pytest.mark.skip(reason="usa MiniLM real: exportar VEEBOT_RUN_MODEL_TESTS=1")
    for item in items:
        if "model" in item.keywords:
            item.add_marker(skip_model)


@dataclass
class LocalUser:
    id: str
    email: str
    tenant_id: str
    password: str = field(repr=False)
    session: Any = field(repr=False)
    auth: Any = field(repr=False)


async def cleanup_users(user_ids: list[str], gotrue: Any, storage: Any = None) -> None:
    """Borra tenants (cascada), objetos de Storage, mensajes de cola y usuarios.

    Los tests que borran un tenant por la API dejan mensajes `delete_namespace` y objetos en `cvs`, porque
    todavía no hay workers (checkpoint 4). Por eso además se barre todo lo que apunte a tenants inexistentes.
    """
    from core.db import system_tx

    if not user_ids:
        return
    async with system_tx() as conn:
        rows = await (await conn.execute(
            "select id::text as id from public.tenants where created_by = any(%s::uuid[])", (user_ids,)
        )).fetchall()
        tenant_ids = [row["id"] for row in rows]
        await conn.execute("delete from public.subscriptions where tenant_id = any(%s::uuid[])", (tenant_ids,))
        await conn.execute("delete from public.tenants where id = any(%s::uuid[])", (tenant_ids,))
        # Un tenant borrado por la API queda en `pending_deletion` con `created_by` nulo: lo purga el cron
        # (`tenant_purge`) recién a los 30 días, así que acá se limpia a mano.
        await conn.execute(
            "delete from public.subscriptions where tenant_id in "
            "(select id from public.tenants where status = 'pending_deletion')"
        )
        await conn.execute("delete from public.tenants where status = 'pending_deletion'")
        objetos = await (await conn.execute(
            "select bucket_id, name from storage.objects "
            "where not exists (select 1 from public.tenants t where t.id::text = split_part(name, '/', 1))"
        )).fetchall()
        for table in QUEUE_TABLES:
            await conn.execute(
                f"delete from pgmq.{table} where message ->> 'tenant_id' = any(%s::text[])", (tenant_ids,)
            )
            await conn.execute(
                f"delete from pgmq.{table} where message ->> 'tenant_id' is not null "
                "and not exists (select 1 from public.tenants t where t.id::text = message ->> 'tenant_id')"
            )
    if storage is not None:
        for bucket in {fila["bucket_id"] for fila in objetos}:
            rutas = [fila["name"] for fila in objetos if fila["bucket_id"] == bucket]
            try:
                await storage.remove(bucket, rutas)
            except Exception:  # el archivo pudo borrarse en el test
                pass
    for user_id in user_ids:
        try:
            await gotrue.admin_delete_user(user_id)
        except Exception:  # el test pudo haberlo borrado
            pass


@pytest.fixture(scope="session")
def settings():
    if os.environ.get("VEEBOT_LOCAL_STACK") != "1":
        pytest.skip("stack local de Supabase no disponible: ejecutar `supabase start`")
    from core.settings import get_settings

    get_settings.cache_clear()
    return get_settings()


@pytest.fixture(scope="session")
async def db_pool(settings):
    from core import db

    pool = await db.open_pool(settings.database_url.get_secret_value(), min_size=1, max_size=5)
    yield pool
    await db.close_pool()


@pytest.fixture(scope="session")
async def http_client():
    async with httpx.AsyncClient(timeout=20.0) as client:
        yield client


@pytest.fixture(scope="session")
def gotrue(settings, http_client):
    from integrations.gotrue import GoTrueClient

    return GoTrueClient(
        http_client,
        settings.auth_url,
        settings.supabase_publishable_key.get_secret_value(),
        settings.supabase_secret_key.get_secret_value(),
    )


@pytest.fixture(scope="session")
def storage(settings, http_client):
    from integrations.storage import StorageClient

    return StorageClient(http_client, settings.storage_url, settings.supabase_secret_key.get_secret_value())


@pytest.fixture(scope="session")
def fake_gemini():
    """Gateway de IA falso: los tests no llaman a Gemini ni gastan cuota de la API."""
    from tests.helpers import FakeGemini

    return FakeGemini()


@pytest.fixture(scope="session")
def fake_smtp():
    """SMTP falso: los tests no mandan correos reales ni necesitan credenciales."""
    from tests.helpers import FakeSmtp

    return FakeSmtp()


@pytest.fixture(scope="session")
def fake_lemon():
    from tests.helpers import FakeLemon

    return FakeLemon()


@pytest.fixture(scope="session")
async def api_client(settings, db_pool, http_client, gotrue, storage, fake_gemini, fake_smtp, fake_lemon):
    """App real por ASGI, con los clientes de los fixtures: no abre puertos ni repite el pool."""
    from httpx import ASGITransport, AsyncClient
    from pydantic import SecretStr

    from core.settings import get_settings as get_settings_dependency
    from main import create_app
    from tests.helpers import LEMON_VARIANT_ID, WEBHOOK_SECRET, WhitespaceTokenizer

    app = create_app(settings)
    app.state.http, app.state.gotrue, app.state.storage = http_client, gotrue, storage
    app.state.tokenizer = WhitespaceTokenizer()
    app.state.gemini = fake_gemini
    app.state.smtp, app.state.lemon = fake_smtp, fake_lemon
    # Sin Pinecone: se ejercita la degradación documentada (RAG sobre `extracted_text`)
    app.state.pinecone = app.state.embedder = None
    # El webhook firma con un secreto de prueba: nunca se usa el valor real del .env
    app.dependency_overrides[get_settings_dependency] = lambda: settings.model_copy(
        update={"lemon_webhook_secret": SecretStr(WEBHOOK_SECRET), "lemon_variant_id": LEMON_VARIANT_ID}
    )
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://veebot.test") as client:
        yield client


@pytest.fixture(scope="session")
async def user_factory(db_pool, gotrue, storage):
    from core.auth import verify_access_token
    from core.context import AuthContext

    created: list[str] = []

    async def create(*, intent: str = "personal", full_name: str = "Usuario de Test") -> LocalUser:
        email = unique_email()
        password = f"Pw-{uuid.uuid4().hex}"
        user = await gotrue.admin_create_user(email, password, {"full_name": full_name, "signup_intent": intent})
        created.append(user["id"])
        session = await gotrue.sign_in_with_password(email, password)
        claims = await verify_access_token(session.access_token)
        return LocalUser(
            id=user["id"],
            email=email,
            tenant_id=(claims.get("app_metadata") or {}).get("active_tenant_id"),
            password=password,
            session=session,
            auth=AuthContext(user_id=claims["sub"], email=claims.get("email"), claims=claims, access_token=session.access_token),
        )

    yield create
    await cleanup_users(created, gotrue, storage)
