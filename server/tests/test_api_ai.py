"""Endpoints de IA con un gateway falso: cuotas, aislamiento, caché del Versus y registro de fallos."""
import pytest

from core.db import system_tx
from integrations.gemini import GeminiError
from tests.helpers import bearer, make_pdf

pytestmark = pytest.mark.asyncio(loop_scope="session")

CV_TEXTO = (
    "Ana Perez\nBackend Developer con 6 anios en Python, FastAPI y PostgreSQL.\n"
    "Lidero la migracion a Kubernetes y el diseno de APIs REST para banca.\n" * 3
)


async def _subir(api_client, user, nombre="ana_perez.pdf", texto=CV_TEXTO):
    respuesta = await api_client.post(
        "/upload", headers=bearer(user), files={"files": (nombre, make_pdf(texto), "application/pdf")}
    )
    return respuesta.json()["candidates"][0]


async def _plan_agency(tenant_id: str) -> None:
    """El plan starter tiene el comparador deshabilitado ([[Planes_y_Limites]])."""
    async with system_tx() as conn:
        await conn.execute(
            "insert into public.subscriptions (tenant_id, plan_id, provider, status) "
            "values (%s::uuid, 'agency', 'manual', 'active')",
            (tenant_id,),
        )


async def _usage(tenant_id: str, metric: str) -> int:
    async with system_tx() as conn:
        fila = await (await conn.execute(
            "select coalesce(sum(used), 0) as used from public.usage_counters "
            "where tenant_id = %s::uuid and metric = %s::public.quota_metric",
            (tenant_id, metric),
        )).fetchone()
    return int(fila["used"])


async def test_asistente_usa_el_pool_y_agota_la_cuota(api_client, user_factory, fake_gemini):
    user = await user_factory()
    fake_gemini.reset()
    await api_client.post("/seed", headers=bearer(user))

    fake_gemini.queue("Te recomiendo a Sofía Rodriguez.")
    respuesta = await api_client.post("/analyze", headers=bearer(user), data={"query": "¿A quién contrato?"})
    cuerpo = respuesta.json()
    assert respuesta.status_code == 200
    assert (cuerpo["response"], cuerpo["usage_count"]) == ("Te recomiendo a Sofía Rodriguez.", 1)
    variables = fake_gemini.calls[0]["variables"]
    assert "Sofía Rodriguez" in variables["candidates_context"], "el contexto sale del pool, no de la pregunta"
    assert variables["user_message"] == "¿A quién contrato?"

    historial = (await api_client.get("/chats/history", headers=bearer(user))).json()
    assert [mensaje["role"] for mensaje in historial["history"]] == ["user", "ai"]
    assert historial["history"][1]["text"] == "Te recomiendo a Sofía Rodriguez."
    assert historial["usage_count"] == 1

    fake_gemini.queue("dos", "tres")
    for _ in range(2):
        assert (await api_client.post("/analyze", headers=bearer(user), data={"query": "otra"})).status_code == 200
    agotada = await api_client.post("/analyze", headers=bearer(user), data={"query": "una más"})
    assert agotada.status_code == 403 and agotada.json()["detail"] == "Premium Feature"
    assert len(fake_gemini.calls) == 3, "la cuarta no llega a la IA"

    limpiado = await api_client.delete("/chat/dashboard", headers=bearer(user))
    assert limpiado.status_code == 200
    despues = (await api_client.get("/chats/history", headers=bearer(user))).json()
    assert despues["history"] == [] and despues["usage_count"] == 3, "borrar el chat no devuelve cuota"


async def test_twin_responde_con_el_cv_y_aisla_por_tenant(api_client, user_factory, fake_gemini):
    user, ajeno = await user_factory(), await user_factory()
    fake_gemini.reset()
    candidato = await _subir(api_client, user)

    fake_gemini.queue("Soy Ana, trabajé 6 años en Python.")
    respuesta = await api_client.post(
        f"/chat/{candidato['id']}", headers=bearer(user), data={"query": "¿Cuál es tu experiencia?"}
    )
    cuerpo = respuesta.json()
    assert respuesta.status_code == 200
    assert (cuerpo["response"], cuerpo["candidate"], cuerpo["user_turn_count"]) == (
        "Soy Ana, trabajé 6 años en Python.", "Ana Perez", 1,
    )
    variables = fake_gemini.calls[0]["variables"]
    assert variables["candidate_name"] == "Ana Perez"
    assert "Backend Developer" in variables["cv_context"], "sin Pinecone, el contexto es el CV extraído"

    memoria = (await api_client.get(f"/twins/{candidato['id']}/memory", headers=bearer(user))).json()
    assert [mensaje["role"] for mensaje in memoria["history"]] == ["user", "assistant"]
    assert memoria["user_turn_count"] == 1

    fake_gemini.queue("Sí, lideré equipos.")
    segunda = await api_client.post(
        f"/chat/{candidato['id']}", headers=bearer(user), data={"query": "¿Lideraste equipos?"}
    )
    assert segunda.status_code == 200
    assert len(fake_gemini.calls[1]["history"]) == 2, "el turno anterior entra como historial"

    ajena = await api_client.post(
        f"/chat/{candidato['id']}", headers=bearer(ajeno), data={"query": "hola"}
    )
    assert ajena.status_code == 404, "un candidato de otro tenant no existe para este usuario"

    borrada = await api_client.delete(f"/twins/{candidato['id']}/memory", headers=bearer(user))
    assert borrada.status_code == 200 and borrada.json()["deleted"] == 4
    vacia = (await api_client.get(f"/twins/{candidato['id']}/memory", headers=bearer(user))).json()
    assert vacia["history"] == [] and vacia["user_turn_count"] == 2, "borrar la memoria no devuelve cuota"

    fake_gemini.queue("tercera")
    assert (await api_client.post(
        f"/chat/{candidato['id']}", headers=bearer(user), data={"query": "tercera"}
    )).status_code == 200
    agotada = await api_client.post(f"/chat/{candidato['id']}", headers=bearer(user), data={"query": "cuarta"})
    assert agotada.status_code == 403 and agotada.json()["detail"] == "Premium Feature"


async def test_fallo_de_la_ia_queda_registrado(api_client, user_factory, fake_gemini):
    user = await user_factory()
    fake_gemini.reset()
    candidato = await _subir(api_client, user)
    fake_gemini.queue(GeminiError(
        "La IA está saturada. Intenta de nuevo en unos minutos.", 503, code="rate_limited",
        request_status="rate_limited", attempt_count=3, latency_ms=30, request_sha256="a" * 64,
    ))
    respuesta = await api_client.post(f"/chat/{candidato['id']}", headers=bearer(user), data={"query": "hola"})
    assert respuesta.status_code == 503

    async with system_tx() as conn:
        fila = await (await conn.execute(
            "select status::text as status, error_code, attempt_count, feature::text as feature "
            "from public.ai_requests where tenant_id = %s::uuid", (user.tenant_id,),
        )).fetchone()
    assert (fila["status"], fila["error_code"], fila["attempt_count"], fila["feature"]) == (
        "rate_limited", "rate_limited", 3, "digital_twin",
    )
    memoria = (await api_client.get(f"/twins/{candidato['id']}/memory", headers=bearer(user))).json()
    assert memoria["history"] == [], "un turno fallido no deja mensajes"


async def test_versus_valida_candidatos_analisis_y_plan(api_client, user_factory, fake_gemini):
    user = await user_factory()
    fake_gemini.reset()
    primero = await _subir(api_client, user, nombre="uno.pdf")
    segundo = await _subir(api_client, user, nombre="dos.pdf", texto=CV_TEXTO + "otra version")

    mismo = await api_client.post(
        "/analyze/compare", headers=bearer(user),
        json={"candidate_id_a": primero["id"], "candidate_id_b": primero["id"]},
    )
    assert mismo.status_code == 400

    sin_analisis = await api_client.post(
        "/analyze/compare", headers=bearer(user),
        json={"candidate_id_a": primero["id"], "candidate_id_b": segundo["id"]},
    )
    assert sin_analisis.status_code == 409

    ajeno = await api_client.post(
        "/analyze/compare", headers=bearer(user),
        json={"candidate_id_a": primero["id"], "candidate_id_b": "00000000-0000-4000-8000-000000000999"},
    )
    assert ajeno.status_code == 404

    await api_client.post("/seed", headers=bearer(user))
    candidatos = (await api_client.get("/candidates", headers=bearer(user))).json()
    con_analisis = [fila["id"] for fila in candidatos if fila["score"] > 0][:2]
    starter = await api_client.post(
        "/analyze/compare", headers=bearer(user),
        json={"candidate_id_a": con_analisis[0], "candidate_id_b": con_analisis[1]},
    )
    assert starter.status_code == 403 and starter.json()["detail"] == "Función exclusiva Premium."
    assert fake_gemini.calls == [], "starter no llega a la IA"


async def test_versus_cachea_y_devuelve_en_el_orden_pedido(api_client, user_factory, fake_gemini):
    user = await user_factory()
    fake_gemini.reset()
    await _plan_agency(user.tenant_id)
    await api_client.post("/seed", headers=bearer(user))
    candidatos = (await api_client.get("/candidates", headers=bearer(user))).json()
    a, b = candidatos[0]["id"], candidatos[1]["id"]

    fake_gemini.queue({
        "winner": "B", "reason": "Más experiencia en producción.",
        "advantage_a": ["Buen frontend", "Liderazgo"], "advantage_b": ["Backend sólido"],
        "verdict": "B encaja mejor en el rol técnico.",
    })
    primera = await api_client.post(
        "/analyze/compare", headers=bearer(user), json={"candidate_id_a": a, "candidate_id_b": b}
    )
    cuerpo = primera.json()
    assert primera.status_code == 200
    assert (cuerpo["winner"], cuerpo["cached"]) == ("B", False)
    assert cuerpo["advantage_a"] == ["Buen frontend", "Liderazgo"] and cuerpo["advantage_b"] == ["Backend sólido"]
    assert cuerpo["reason"] == "Más experiencia en producción."
    assert await _usage(user.tenant_id, "comparisons") == 1

    repetida = (await api_client.post(
        "/analyze/compare", headers=bearer(user), json={"candidate_id_a": a, "candidate_id_b": b}
    )).json()
    assert repetida["cached"] is True and repetida["comparison_id"] == cuerpo["comparison_id"]
    assert len(fake_gemini.calls) == 1, "la caché no vuelve a llamar a Gemini"
    assert await _usage(user.tenant_id, "comparisons") == 1, "ni consume cuota"

    invertida = (await api_client.post(
        "/analyze/compare", headers=bearer(user), json={"candidate_id_a": b, "candidate_id_b": a}
    )).json()
    assert invertida["cached"] is True and invertida["winner"] == "A", "el ganador se reorienta"
    assert invertida["advantage_a"] == ["Backend sólido"] and invertida["advantage_b"] == [
        "Buen frontend", "Liderazgo"
    ]

    async with system_tx() as conn:
        registro = await (await conn.execute(
            "select feature::text as feature, status::text as status, total_tokens "
            "from public.ai_requests where tenant_id = %s::uuid and feature = 'versus'", (user.tenant_id,),
        )).fetchall()
    assert len(registro) == 1 and registro[0]["status"] == "succeeded" and registro[0]["total_tokens"] == 160
