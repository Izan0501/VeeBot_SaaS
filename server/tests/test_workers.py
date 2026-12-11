"""Workers de colas: sincronización con Pinecone, scoring y política de reintentos (Colas_pgmq)."""
import pytest

from core.db import system_tx
from integrations.ai_base import AiError
from integrations.gemini import GeminiError
from integrations.pinecone_store import PineconeStore, candidate_prefix, vector_id
from repositories import queues
from tests.helpers import FakeEmbedder, FakeGemini, FakeVectorIndex, bearer, make_pdf
from workers.ai_scoring import AiScoringHandler
from workers.runner import MAX_READ_CT, drain_once
from workers.vector_sync import NOT_CONFIGURED, VectorSyncHandler

pytestmark = pytest.mark.asyncio(loop_scope="session")

CV_TEXTO = (
    "Ana Perez\nBackend Developer con 6 anios en Python, FastAPI y PostgreSQL.\n"
    "Lidero la migracion a Kubernetes y el diseno de APIs REST para banca.\n" * 3
)


async def _purgar(cola: str) -> None:
    """Los mensajes de tests anteriores viven hasta el final de la sesión: se vacía la cola primero."""
    async with system_tx() as conn:
        await conn.execute(f"delete from pgmq.q_{queues._known(cola)}")


async def _subir(api_client, user, nombre="ana_perez.pdf", texto=CV_TEXTO):
    respuesta = await api_client.post(
        "/upload", headers=bearer(user), files={"files": (nombre, make_pdf(texto), "application/pdf")}
    )
    return respuesta.json()["candidates"][0]


async def _chunks(tenant_id: str) -> list[dict]:
    async with system_tx() as conn:
        return await (await conn.execute(
            "select id::text as id, sync_status::text as estado, sync_error, pinecone_vector_id, "
            "candidate_id::text as candidate_id, document_id::text as document_id, chunk_index "
            "from public.candidate_document_chunks where tenant_id = %s::uuid order by chunk_index",
            (tenant_id,),
        )).fetchall()


async def test_vector_sync_embebe_y_marca_synced(api_client, user_factory):
    user = await user_factory()
    await _purgar(queues.VECTOR_SYNC)
    candidato = await _subir(api_client, user)
    indice = FakeVectorIndex()

    stats = await drain_once(queues.VECTOR_SYNC, VectorSyncHandler(PineconeStore(indice), FakeEmbedder()))
    assert (stats.read, stats.archived, stats.retried) == (1, 1, 0)

    chunks = await _chunks(user.tenant_id)
    assert chunks and all(chunk["estado"] == "synced" and chunk["sync_error"] is None for chunk in chunks)
    guardado = indice.vectors[(user.tenant_id, chunks[0]["pinecone_vector_id"])]
    assert guardado["id"] == vector_id(candidato["id"], chunks[0]["document_id"], 0)
    assert len(guardado["values"]) == 384
    assert set(guardado["metadata"]) == {
        "tenant_id", "candidate_id", "document_id", "chunk_index", "embedding_model", "content_sha256"
    }, "la metadata no lleva PII ni texto ([[Contrato_Pinecone]])"


async def test_vector_sync_sin_pinecone_deja_los_chunks_en_failed(api_client, user_factory):
    user = await user_factory()
    await _purgar(queues.VECTOR_SYNC)
    await _subir(api_client, user)

    stats = await drain_once(queues.VECTOR_SYNC, VectorSyncHandler(None, None))
    assert (stats.archived, stats.retried) == (1, 0), "no se reintenta para siempre en desarrollo"
    chunks = await _chunks(user.tenant_id)
    assert chunks and all(chunk["estado"] == "failed" and chunk["sync_error"] == NOT_CONFIGURED for chunk in chunks)


async def test_vector_sync_borra_por_prefijo_y_reconcilia(api_client, user_factory):
    user = await user_factory()
    await _purgar(queues.VECTOR_SYNC)
    candidato = await _subir(api_client, user)
    indice = FakeVectorIndex()
    handler = VectorSyncHandler(PineconeStore(indice), FakeEmbedder())
    await drain_once(queues.VECTOR_SYNC, handler)
    assert any(ns == user.tenant_id for ns, _ in indice.vectors)

    await api_client.delete(f"/candidates/{candidato['id']}", headers=bearer(user))
    stats = await drain_once(queues.VECTOR_SYNC, handler)
    assert stats.archived == 1
    assert not any(
        vid.startswith(candidate_prefix(candidato["id"])) for ns, vid in indice.vectors if ns == user.tenant_id
    ), "el trigger encoló delete_prefix y el worker lo aplicó"

    # Reconcile: un vector huérfano se borra y los chunks sin sincronizar se re-encolan
    nuevo = await _subir(api_client, user, nombre="segundo.pdf", texto=CV_TEXTO + "segunda version")
    await _purgar(queues.VECTOR_SYNC)
    indice.vectors[(user.tenant_id, "cand#huerfano#doc#x#chunk#0")] = {
        "id": "cand#huerfano#doc#x#chunk#0", "values": [0.1] * 384, "metadata": {"candidate_id": "huerfano"},
    }
    async with system_tx() as conn:
        await queues.send(conn, queues.VECTOR_SYNC, {"op": "reconcile", "tenant_id": user.tenant_id})
    await drain_once(queues.VECTOR_SYNC, handler)
    assert ("huerfano" not in str(indice.vectors)), "el reconcile borra lo que Postgres no tiene como synced"

    pendiente = await drain_once(queues.VECTOR_SYNC, handler)
    assert pendiente.read == 1, "el reconcile re-encoló los chunks sin sincronizar"
    chunks = [chunk for chunk in await _chunks(user.tenant_id) if chunk["candidate_id"] == nuevo["id"]]
    assert chunks and all(chunk["estado"] == "synced" for chunk in chunks)


async def test_runner_abandona_un_mensaje_envenenado(user_factory):
    user = await user_factory()
    await _purgar(queues.AI_SCORING)
    async with system_tx() as conn:
        await queues.send(conn, queues.AI_SCORING, {"tenant_id": user.tenant_id, "envenenado": True})

    async def siempre_falla(mensaje: dict) -> None:
        raise RuntimeError("handler roto")

    stats = None
    for _ in range(MAX_READ_CT + 1):
        stats = await drain_once(queues.AI_SCORING, siempre_falla, visibility_seconds=0, stats=stats)
    assert (stats.retried, stats.abandoned) == (MAX_READ_CT, 1)
    assert stats.errors[0].startswith("RuntimeError")

    vacia = await drain_once(queues.AI_SCORING, siempre_falla, visibility_seconds=0)
    assert vacia.read == 0, "el mensaje quedó archivado, no girando"


async def test_ai_scoring_analiza_auto_rechaza_y_es_idempotente(api_client, user_factory):
    user = await user_factory()
    await _purgar(queues.AI_SCORING)
    await api_client.put(
        "/auth/me", headers=bearer(user),
        json={"name": "Owner", "role": "Free", "min_score": 80, "auto_reject": True},
    )
    candidato = await _subir(api_client, user)

    fake = FakeGemini()
    fake.queue({
        "role": "Backend Developer", "score": 45, "skills": ["Python", "FastAPI", "Python"],
        "summary": "Perfil junior con bases correctas.", "score_breakdown": {"experiencia": 5},
    })
    stats = await drain_once(queues.AI_SCORING, AiScoringHandler(fake))
    assert (stats.archived, stats.retried) == (1, 0)
    assert fake.calls[0]["feature"] == "cv_scoring"
    assert "Backend Developer" in fake.calls[0]["variables"]["cv_text"]

    detalle = (await api_client.get(f"/candidates/{candidato['id']}", headers=bearer(user))).json()
    assert (detalle["role"], detalle["score"]) == ("Backend Developer", 45)
    listado = (await api_client.get("/candidates", headers=bearer(user))).json()
    assert listado[0]["status"] == "Rechazado Automático" and listado[0]["auto_rejected"] is True
    assert listado[0]["skills"] == ["Python", "FastAPI"], "las skills repetidas se deduplican"

    async with system_tx() as conn:
        analisis = await (await conn.execute(
            "select fit_tier::text as fit_tier, threshold_snapshot, auto_rejected, ai_request_id is not null as con_request "
            "from public.candidate_analyses where tenant_id = %s::uuid and is_current", (user.tenant_id,),
        )).fetchall()
        evento = await (await conn.execute(
            "select reason::text as reason, to_stage::text as to_stage from public.candidate_stage_events "
            "where tenant_id = %s::uuid and to_stage = 'auto_rejected'", (user.tenant_id,),
        )).fetchone()
    assert len(analisis) == 1
    assert (analisis[0]["fit_tier"], analisis[0]["threshold_snapshot"], analisis[0]["auto_rejected"]) == (
        "low", 80, True,
    )
    assert analisis[0]["con_request"] is True and evento["reason"] == "auto_reject"

    # Idempotencia: el mismo mensaje no vuelve a llamar a la IA ni duplica el análisis
    async with system_tx() as conn:
        documento = await (await conn.execute(
            "select id::text as id from public.candidate_documents where candidate_id = %s::uuid",
            (candidato["id"],),
        )).fetchone()
        await queues.send(conn, queues.AI_SCORING, {
            "tenant_id": user.tenant_id, "candidate_id": candidato["id"], "document_id": documento["id"],
        })
    repetido = await drain_once(queues.AI_SCORING, AiScoringHandler(fake))
    assert repetido.archived == 1 and len(fake.calls) == 1
    async with system_tx() as conn:
        total = await (await conn.execute(
            "select count(*) as n from public.candidate_analyses where tenant_id = %s::uuid", (user.tenant_id,)
        )).fetchone()
    assert total["n"] == 1


async def test_ai_scoring_sobrevive_a_un_tenant_borrado_mientras_llamaba_a_la_ia(api_client, user_factory):
    """La carrera real: el tenant existe al empezar y desaparece antes de registrar el fallo.

    `log_failure` insertaba entonces en `ai_requests` con una FK que ya no apunta a nada, la
    `ForeignKeyViolation` subía al runner y el mensaje se reintentaba para siempre. Medido el
    2026-09-16 con el teardown de los tests borrando tenants mientras el worker estaba en vuelo.
    """
    user = await user_factory()
    await _purgar(queues.AI_SCORING)
    await _subir(api_client, user)

    class BorraElTenantYFalla:
        """Reproduce la carrera de forma determinista: borra el tenant y recién entonces falla."""

        def __init__(self, tenant_id: str) -> None:
            self.tenant_id = tenant_id
            self.calls: list[str] = []

        async def generate(self, template, variables, history=None):
            self.calls.append(template.feature)
            async with system_tx() as conn:
                await conn.execute("delete from public.tenants where id = %s::uuid", (self.tenant_id,))
            raise AiError(
                "La IA no pudo responder a este contenido.", 422, code="blocked", request_status="blocked",
                attempt_count=1, latency_ms=10, request_sha256="c" * 64, provider="google",
            )

    fake = BorraElTenantYFalla(user.tenant_id)
    stats = await drain_once(queues.AI_SCORING, AiScoringHandler(fake))

    assert fake.calls == ["cv_scoring"], "la IA se llamó una vez"
    assert stats.errors == [], f"ninguna excepción debe subir al runner, y subió: {stats.errors}"
    assert (stats.archived, stats.retried) == (1, 0), "un fallo no reintentable se archiva, no gira"


async def test_ai_scoring_reintenta_si_la_ia_esta_saturada(api_client, user_factory):
    user = await user_factory()
    await _purgar(queues.AI_SCORING)
    await _subir(api_client, user)

    fake = FakeGemini()
    fake.queue(GeminiError(
        "La IA está saturada.", 503, code="rate_limited", request_status="rate_limited",
        attempt_count=3, latency_ms=20, request_sha256="b" * 64,
    ))
    stats = await drain_once(queues.AI_SCORING, AiScoringHandler(fake))
    assert (stats.retried, stats.archived) == (1, 0), "un 429 vuelve a la cola"

    async with system_tx() as conn:
        registro = await (await conn.execute(
            "select status::text as status, error_code from public.ai_requests where tenant_id = %s::uuid",
            (user.tenant_id,),
        )).fetchone()
        analisis = await (await conn.execute(
            "select count(*) as n from public.candidate_analyses where tenant_id = %s::uuid", (user.tenant_id,)
        )).fetchone()
    assert (registro["status"], registro["error_code"]) == ("rate_limited", "rate_limited")
    assert analisis["n"] == 0
