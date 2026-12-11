"""Ingesta de CVs y endpoints de candidatos contra el stack local (Pipeline_Vectorial)."""
import csv
import io

import pytest

from core.db import system_tx
from tests.helpers import bearer, make_pdf

pytestmark = pytest.mark.asyncio(loop_scope="session")

CV_TEXTO = (
    "Ana Perez\nana.perez@example.com\nBackend Developer con 6 anios en Python, FastAPI y PostgreSQL.\n"
    "Lidero la migracion a Kubernetes y el diseno de APIs REST para banca.\n" * 3
)


async def _subir(api_client, user, nombre="ana_perez.pdf", texto=CV_TEXTO):
    return await api_client.post(
        "/upload", headers=bearer(user), files={"files": (nombre, make_pdf(texto), "application/pdf")}
    )


async def test_ingesta_crea_candidato_documento_chunks_y_colas(api_client, user_factory):
    user = await user_factory()
    respuesta = await _subir(api_client, user)
    cuerpo = respuesta.json()
    assert respuesta.status_code == 200 and cuerpo["status"] == "success"
    [candidato] = cuerpo["candidates"]
    assert (candidato["name"], candidato["status"], candidato["duplicate"]) == ("Ana Perez", "pending_analysis", False)
    assert "text" not in candidato, "la respuesta ya no devuelve el CV completo"

    async with system_tx() as conn:
        documento = await (await conn.execute(
            "select d.id::text as id, d.processing_status::text as estado, d.sha256, d.storage_path, "
            "d.extraction_method, d.text_char_count, c.email::text as email "
            "from public.candidate_documents d join public.candidates c on c.id = d.candidate_id "
            "where d.candidate_id = %s::uuid", (candidato["id"],),
        )).fetchone()
        chunks = await (await conn.execute(
            "select chunk_index, sync_status::text as estado, pinecone_vector_id, token_count "
            "from public.candidate_document_chunks where candidate_id = %s::uuid order by chunk_index",
            (candidato["id"],),
        )).fetchall()
        mensajes = await (await conn.execute(
            "select 'vector_sync' as cola, message from pgmq.q_vector_sync "
            "where message ->> 'tenant_id' = %(tenant)s "
            "union all select 'ai_scoring', message from pgmq.q_ai_scoring where message ->> 'tenant_id' = %(tenant)s",
            {"tenant": user.tenant_id},
        )).fetchall()

    assert documento["estado"] == "extracted" and documento["extraction_method"] == "pypdf"
    assert documento["storage_path"] == f"{user.tenant_id}/{candidato['id']}/{documento['id']}.pdf"
    assert documento["email"] == "ana.perez@example.com", "el email se rescata del texto del CV"
    assert len(documento["sha256"]) == 64 and documento["text_char_count"] > 0
    assert chunks and all(c["estado"] == "pending" for c in chunks)
    assert chunks[0]["pinecone_vector_id"] == f"cand#{candidato['id']}#doc#{documento['id']}#chunk#0"

    colas = {m["cola"] for m in mensajes}
    assert colas == {"vector_sync", "ai_scoring"}
    vector = next(m["message"] for m in mensajes if m["cola"] == "vector_sync")
    scoring = next(m["message"] for m in mensajes if m["cola"] == "ai_scoring")
    assert vector["op"] == "upsert" and len(vector["chunk_ids"]) == len(chunks)
    assert scoring["candidate_id"] == candidato["id"] and scoring["document_id"] == documento["id"]


async def test_duplicado_y_archivo_invalido(api_client, user_factory):
    user = await user_factory()
    primero = (await _subir(api_client, user)).json()["candidates"][0]
    repetido = (await _subir(api_client, user, nombre="otro_nombre.pdf")).json()["candidates"][0]
    assert repetido["duplicate"] is True and repetido["id"] == primero["id"]

    invalido = await api_client.post(
        "/upload", headers=bearer(user), files={"files": ("notas.pdf", b"esto no es un pdf", "application/pdf")}
    )
    assert invalido.status_code == 400 and "Todos los archivos fallaron" in invalido.json()["detail"]

    async with system_tx() as conn:
        total = await (await conn.execute(
            "select count(*) as n from public.candidates where tenant_id = %s::uuid", (user.tenant_id,)
        )).fetchone()
    assert total["n"] == 1


async def test_listado_detalle_y_aislamiento(api_client, user_factory):
    user, ajeno = await user_factory(), await user_factory()
    candidato = (await _subir(api_client, user)).json()["candidates"][0]

    listado = await api_client.get("/candidates", headers=bearer(user))
    [fila] = listado.json()
    assert set(fila) >= {"id", "name", "role", "score", "status", "date", "summary", "skills", "email"}
    assert (fila["role"], fila["score"], fila["status"]) == ("Pendiente de análisis", 0, "pending_analysis")
    assert len(fila["date"]) == 11 and fila["created_at"].startswith("20")

    detalle = (await api_client.get(f"/candidates/{candidato['id']}", headers=bearer(user))).json()
    assert "Backend Developer" in detalle["text"], "el Digital Twin necesita el CV completo (H08)"

    assert (await api_client.get(f"/candidates/{candidato['id']}", headers=bearer(ajeno))).status_code == 404
    assert (await api_client.get("/candidates", headers=bearer(ajeno))).json() == []
    assert (await api_client.delete(f"/candidates/{candidato['id']}", headers=bearer(ajeno))).status_code == 404


async def test_borrado_individual_y_masivo(api_client, user_factory):
    user = await user_factory()
    candidato = (await _subir(api_client, user)).json()["candidates"][0]
    borrado = await api_client.delete(f"/candidates/{candidato['id']}", headers=bearer(user))
    assert borrado.status_code == 200 and borrado.json()["status"] == "success"
    assert (await api_client.get(f"/candidates/{candidato['id']}", headers=bearer(user))).status_code == 404

    async with system_tx() as conn:
        limpieza = await (await conn.execute(
            "select message from pgmq.q_vector_sync where message ->> 'tenant_id' = %s and message ->> 'op' = 'delete_prefix'",
            (user.tenant_id,),
        )).fetchall()
    assert limpieza, "el trigger encola el borrado de vectores"

    await _subir(api_client, user, texto=CV_TEXTO + "otra version")
    masivo = await api_client.delete("/candidates", headers=bearer(user))
    assert masivo.status_code == 200 and (await api_client.get("/candidates", headers=bearer(user))).json() == []


async def test_seed_aplica_el_umbral_y_export_csv(api_client, user_factory):
    user = await user_factory()
    vacio = await api_client.get("/export-csv", headers=bearer(user))
    assert vacio.status_code == 404

    assert (await api_client.post("/seed", headers=bearer(user))).status_code == 200
    candidatos = (await api_client.get("/candidates", headers=bearer(user))).json()
    estados = {fila["name"]: fila["status"] for fila in candidatos}
    assert len(candidatos) == 5
    assert estados["Sofía Rodriguez"] == "Alto Potencial" and estados["Juan Lopez"] == "Bajo Potencial"
    assert candidatos[0]["score"] == 92 and "React" in candidatos[0]["skills"]

    csv_respuesta = await api_client.get("/export-csv", headers=bearer(user))
    assert csv_respuesta.status_code == 200 and csv_respuesta.headers["content-type"].startswith("text/csv")
    filas = list(csv.reader(io.StringIO(csv_respuesta.content.decode("utf-8-sig"))))
    assert filas[0] == ["ID", "Nombre", "Rol Detectado", "Puntaje (0-100)", "Estado", "Fecha Subida", "Skills"]
    assert len(filas) == 6 and filas[1][1] == "Sofía Rodriguez"


async def test_seed_con_auto_rechazo_marca_la_etapa(api_client, user_factory):
    user = await user_factory()
    await api_client.put(
        "/auth/me", headers=bearer(user),
        json={"name": "Owner", "role": "Free", "min_score": 80, "auto_reject": True},
    )
    assert (await api_client.post("/seed", headers=bearer(user))).status_code == 200
    estados = {fila["name"]: fila for fila in (await api_client.get("/candidates", headers=bearer(user))).json()}
    juan = estados["Juan Lopez"]
    assert (juan["status"], juan["pipeline_stage"], juan["auto_rejected"]) == ("Rechazado Automático", "auto_rejected", True)
    assert estados["Lucía Mendez"]["status"] == "Medio Potencial", "74 cae en la banda 60–79"

    async with system_tx() as conn:
        evento = await (await conn.execute(
            "select reason::text as reason from public.candidate_stage_events "
            "where candidate_id = %s::uuid and to_stage = 'auto_rejected'", (juan["id"],),
        )).fetchone()
    assert evento["reason"] == "auto_reject"
