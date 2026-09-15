"""user_tx aplica RLS y system_tx no; tenant activo validado contra membresías; errores de Postgres a HTTP."""
import httpx
import psycopg
import pytest
from fastapi import Depends, FastAPI

from core.auth import get_auth
from core.db import set_stage_reason, system_tx, user_tx
from core.errors import install_error_handlers
from core.tenancy import get_tenant, require_admin
from tests.helpers import bearer

pytestmark = pytest.mark.asyncio(loop_scope="session")


def _app() -> FastAPI:
    app = FastAPI()
    install_error_handlers(app)

    @app.get("/tenant")
    async def tenant(current=Depends(get_tenant)):
        return {"tenant_id": current.tenant_id, "role": current.role, "kind": current.kind}

    @app.get("/admin")
    async def admin(current=Depends(require_admin)):
        return {"ok": True}

    @app.post("/org-reservada")
    async def org_reservada(auth=Depends(get_auth)):
        async with user_tx(auth) as conn:
            await conn.execute("select public.create_organization_tenant('Reservada', 'api')")

    @app.post("/alta-directa")
    async def alta_directa(auth=Depends(get_auth)):
        async with user_tx(auth) as conn:
            await conn.execute(
                "insert into public.tenant_memberships (tenant_id, user_id, role) values (%s, %s, 'viewer')",
                (auth.claims["app_metadata"]["active_tenant_id"], auth.user_id),
            )

    return app


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=_app()), base_url="http://test")


async def test_user_tx_solo_ve_su_tenant(user_factory):
    a, _ = await user_factory(), await user_factory()
    async with user_tx(a.auth) as conn:
        rows = await (await conn.execute("select id::text as id from public.tenants")).fetchall()
    assert [row["id"] for row in rows] == [a.tenant_id]


async def test_user_tx_no_escribe_en_otro_tenant(user_factory):
    a, b = await user_factory(), await user_factory()
    with pytest.raises(psycopg.errors.InsufficientPrivilege):
        async with user_tx(a.auth) as conn:
            await conn.execute(
                "insert into public.candidates (tenant_id, full_name, uploaded_by) values (%s, 'Intruso', %s)",
                (b.tenant_id, a.id),
            )


async def test_system_tx_ignora_rls_y_la_conexion_vuelve_limpia(user_factory):
    a, b = await user_factory(), await user_factory()
    for _ in range(3):
        async with user_tx(a.auth) as conn:
            await conn.execute("select 1")
    async with system_tx() as conn:
        row = await (await conn.execute(
            "select current_user as usuario, coalesce(current_setting('request.jwt.claims', true), '') as claims, "
            "(select count(*) from public.tenants where id = any(%s::uuid[])) as visibles",
            ([a.tenant_id, b.tenant_id],),
        )).fetchone()
    assert row == {"usuario": "postgres", "claims": "", "visibles": 2}


async def test_system_tx_con_usuario_registra_actor_y_motivo(user_factory):
    a = await user_factory()
    async with system_tx(a.auth) as conn:
        candidate = await (await conn.execute(
            "insert into public.candidates (tenant_id, full_name, uploaded_by) values (%s, 'Candidata', %s) "
            "returning id::text as id",
            (a.tenant_id, a.id),
        )).fetchone()
        await set_stage_reason(conn, "auto_reject")
        await conn.execute("update public.candidates set pipeline_stage = 'auto_rejected' where id = %s", (candidate["id"],))
        event = await (await conn.execute(
            "select reason, actor_user_id::text as actor from public.candidate_stage_events "
            "where candidate_id = %s and to_stage = 'auto_rejected'",
            (candidate["id"],),
        )).fetchone()
    assert event == {"reason": "auto_reject", "actor": a.id}


async def test_get_tenant_valida_la_membresia(user_factory):
    a, b = await user_factory(), await user_factory()
    async with _client() as http:
        own = await http.get("/tenant", headers=bearer(a))
        foreign = await http.get("/tenant", headers={**bearer(a), "X-Tenant-Id": b.tenant_id})
        invalid = await http.get("/tenant", headers={**bearer(a), "X-Tenant-Id": "no-es-uuid"})
    assert own.status_code == 200
    assert own.json() == {"tenant_id": a.tenant_id, "role": "owner", "kind": "personal"}
    assert foreign.status_code == 403
    assert invalid.status_code == 400


async def test_require_admin_bloquea_a_un_viewer(user_factory):
    owner, viewer = await user_factory(), await user_factory()
    async with system_tx() as conn:
        await conn.execute(
            "insert into public.tenant_memberships (tenant_id, user_id, role, status, joined_at) "
            "values (%s, %s, 'viewer', 'active', now())",
            (owner.tenant_id, viewer.id),
        )
    async with _client() as http:
        denied = await http.get("/admin", headers={**bearer(viewer), "X-Tenant-Id": owner.tenant_id})
        allowed = await http.get("/admin", headers=bearer(owner))
    assert denied.status_code == 403
    assert allowed.status_code == 200


async def test_errores_de_postgres_a_http(user_factory):
    a = await user_factory()
    async with _client() as http:
        reserved = await http.post("/org-reservada", headers=bearer(a))
        direct = await http.post("/alta-directa", headers=bearer(a))
    assert reserved.status_code == 400
    assert reserved.json() == {"detail": 'El subdominio "api" está reservado'}
    assert direct.status_code == 403
    assert direct.json() == {"detail": "No tienes permisos para esta acción."}
