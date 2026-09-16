"""Endpoints de IA: asistente del dashboard, Digital Twin y Versus (ADR_05_IA_Solo_Backend).

Los tres siguen el mismo orden: verificar acceso con `user_tx`, consumir cuota, recuperar contexto de
Postgres, llamar a Gemini y guardar los artefactos. La cuota se consume **antes** de la llamada, que es lo
que cierra la carrera del paywall ([[H10_Paywall_No_Atomico]]).
"""
import asyncio
import logging
from typing import Any

from fastapi import APIRouter, Body, Depends, Form, HTTPException, status
from pydantic import BaseModel

from api.deps import get_embedder, get_gemini, get_pinecone
from core.auth import get_auth
from core.context import AuthContext, TenantContext
from core.db import system_tx, user_tx
from core.tenancy import get_tenant
from domain import rag
from integrations.gemini import ChatTurn, GeminiError
from repositories import ai_requests, candidates as candidates_repo, chunks as chunks_repo
from repositories import comparisons as comparisons_repo, conversations
from repositories.prompts import get_active_prompt
from repositories.quota import consume_quota, current_usage

logger = logging.getLogger("veebot.ai")
router = APIRouter(tags=["IA"])

QUOTA_DETAIL = "Premium Feature"
COMPARISON_QUOTA_DETAIL = "Función exclusiva Premium."
HISTORY_TURNS = 6
TWIN_TOP_K = 8
ASSISTANT_TOP_K = 8
VERSUS_TOP_K = 6


class CompareRequest(BaseModel):
    candidate_id_a: str
    candidate_id_b: str


async def _retrieve(
    conn: Any,
    *,
    tenant_id: str,
    query: str,
    store: Any,
    embedder: Any,
    candidate_id: str | None = None,
    top_k: int = TWIN_TOP_K,
) -> list[dict[str, Any]]:
    """Pinecone devuelve IDs; el texto se lee de Postgres filtrando por tenant ([[Contrato_Pinecone]])."""
    if store is None or embedder is None:
        return []
    try:
        [vector] = await embedder.embed_async([query])
        matches = await asyncio.to_thread(
            store.query, tenant_id, vector, top_k=top_k, candidate_id=candidate_id
        )
    except Exception:
        logger.exception("Falló la recuperación vectorial; se usa el texto del CV")
        return []
    return await chunks_repo.by_vector_ids(conn, tenant_id, [match.id for match in matches])


def _history(rows: list[dict[str, Any]]) -> list[ChatTurn]:
    return [ChatTurn(role=row["role"], content=row["content"]) for row in rows if row["role"] != "system"]


async def _log_failed_call(
    *, tenant_id: str, template: Any, error: GeminiError, auth: AuthContext, **extra: Any
) -> None:
    """En transacción aparte: la del flujo puede haberse revertido."""
    try:
        async with system_tx(auth) as conn:
            await ai_requests.log_failure(
                conn, tenant_id=tenant_id, template=template, error=error, user_id=auth.user_id, **extra
            )
    except Exception:
        logger.exception("No se pudo registrar el ai_request fallido")


# ── Asistente del dashboard (Flujo_Asistente_Dashboard) ─────────────────────


@router.post("/analyze")
async def dashboard_assistant(
    query: str = Form(...),
    tenant: TenantContext = Depends(get_tenant),
    auth: AuthContext = Depends(get_auth),
    gemini: Any = Depends(get_gemini),
    store: Any = Depends(get_pinecone),
    embedder: Any = Depends(get_embedder),
) -> dict[str, Any]:
    async with system_tx(auth) as conn:
        if not await consume_quota(conn, tenant.tenant_id, "ai_dashboard_queries"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, QUOTA_DETAIL)
        template = await get_active_prompt(conn, "dashboard_assistant")
        conversation_id = await conversations.get_or_create_assistant(
            conn, tenant.tenant_id, auth.user_id, "Asistente"
        )
        historial = await conversations.recent_messages(conn, tenant.tenant_id, conversation_id, HISTORY_TURNS)
        recuperados = await _retrieve(
            conn, tenant_id=tenant.tenant_id, query=query, store=store, embedder=embedder, top_k=ASSISTANT_TOP_K
        )
        if recuperados:
            vistos = {chunk["candidate_id"] for chunk in recuperados}
            filas = [
                fila for fila in await candidates_repo.list_for_tenant(conn, tenant.tenant_id)
                if str(fila["id"]) in vistos
            ]
        else:
            filas = await candidates_repo.list_for_tenant(conn, tenant.tenant_id)
        contexto = rag.candidates_context(filas)

    try:
        resultado = await gemini.generate(
            template, {"candidates_context": contexto, "user_message": query}, _history(historial)
        )
    except GeminiError as error:
        await _log_failed_call(
            tenant_id=tenant.tenant_id, template=template, error=error, auth=auth, conversation_id=conversation_id
        )
        raise

    async with system_tx(auth) as conn:
        request_id = await ai_requests.log_success(
            conn, tenant_id=tenant.tenant_id, template=template, result=resultado,
            user_id=auth.user_id, conversation_id=conversation_id,
        )
        await conversations.insert_message(
            conn, tenant_id=tenant.tenant_id, conversation_id=conversation_id, role="user", content=query
        )
        await conversations.insert_message(
            conn, tenant_id=tenant.tenant_id, conversation_id=conversation_id, role="assistant",
            content=resultado.text, ai_request_id=request_id,
            retrieved_chunk_ids=[chunk["id"] for chunk in recuperados] or None,
        )
        usadas = await current_usage(conn, tenant.tenant_id, "ai_dashboard_queries")
    return {"response": resultado.text, "usage_count": usadas}


@router.get("/chats/history")
async def dashboard_history(
    tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> dict[str, Any]:
    """`usage_count` sale de `usage_counters`: borrar el chat no devuelve consultas."""
    historial: list[dict[str, Any]] = []
    async with user_tx(auth) as conn:
        conversation_id = await conversations.find_assistant(conn, tenant.tenant_id, auth.user_id)
        if conversation_id:
            historial = await conversations.messages(conn, tenant.tenant_id, conversation_id)
    async with system_tx(auth) as conn:
        usadas = await current_usage(conn, tenant.tenant_id, "ai_dashboard_queries")
    return {
        "history": [
            {"id": str(mensaje["id"]), "role": "ai" if mensaje["role"] == "assistant" else "user",
             "text": mensaje["content"]}
            for mensaje in historial
        ],
        "usage_count": usadas,
    }


@router.delete("/chat/dashboard")
async def clear_dashboard_chat(
    tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> dict[str, str]:
    async with user_tx(auth) as conn:
        await conversations.delete_assistant(conn, tenant.tenant_id)
    return {"status": "success", "message": "Historial eliminado"}


# ── Digital Twin (Flujo_Digital_Twin) ───────────────────────────────────────


@router.post("/chat/{candidate_id}")
async def digital_twin_chat(
    candidate_id: str,
    query: str = Form(...),
    tenant: TenantContext = Depends(get_tenant),
    auth: AuthContext = Depends(get_auth),
    gemini: Any = Depends(get_gemini),
    store: Any = Depends(get_pinecone),
    embedder: Any = Depends(get_embedder),
) -> dict[str, Any]:
    async with user_tx(auth) as conn:
        candidato = await candidates_repo.detail(conn, tenant.tenant_id, candidate_id)
    if candidato is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Candidato no encontrado")
    nombre = candidato["full_name"]

    async with system_tx(auth) as conn:
        if not await consume_quota(conn, tenant.tenant_id, "twin_messages"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, QUOTA_DETAIL)
        template = await get_active_prompt(conn, "digital_twin")
        conversation_id = await conversations.get_or_create_twin(
            conn, tenant.tenant_id, auth.user_id, candidate_id, nombre
        )
        historial = await conversations.recent_messages(conn, tenant.tenant_id, conversation_id, HISTORY_TURNS)
        recuperados = await _retrieve(
            conn, tenant_id=tenant.tenant_id, query=query, store=store, embedder=embedder,
            candidate_id=candidate_id, top_k=TWIN_TOP_K,
        )
    contexto = rag.chunk_context(recuperados) if recuperados else rag.truncate(
        candidato.get("extracted_text") or "", rag.TWIN_CONTEXT_CHARS
    )

    try:
        resultado = await gemini.generate(
            template,
            {"candidate_name": nombre, "cv_context": contexto or "Sin información del CV.", "user_message": query},
            _history(historial),
        )
    except GeminiError as error:
        await _log_failed_call(
            tenant_id=tenant.tenant_id, template=template, error=error, auth=auth,
            candidate_id=candidate_id, conversation_id=conversation_id,
        )
        raise

    async with system_tx(auth) as conn:
        request_id = await ai_requests.log_success(
            conn, tenant_id=tenant.tenant_id, template=template, result=resultado, user_id=auth.user_id,
            candidate_id=candidate_id, conversation_id=conversation_id,
        )
        await conversations.insert_message(
            conn, tenant_id=tenant.tenant_id, conversation_id=conversation_id, role="user", content=query
        )
        await conversations.insert_message(
            conn, tenant_id=tenant.tenant_id, conversation_id=conversation_id, role="assistant",
            content=resultado.text, ai_request_id=request_id,
            retrieved_chunk_ids=[chunk["id"] for chunk in recuperados] or None,
        )
        usadas = await current_usage(conn, tenant.tenant_id, "twin_messages")
    return {"response": resultado.text, "candidate": nombre, "user_turn_count": usadas}


@router.get("/twins/{candidate_id}/memory")
async def twin_memory(
    candidate_id: str, tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> dict[str, Any]:
    historial: list[dict[str, Any]] = []
    async with user_tx(auth) as conn:
        conversation_id = await conversations.find_twin(conn, tenant.tenant_id, auth.user_id, candidate_id)
        if conversation_id:
            historial = await conversations.messages(conn, tenant.tenant_id, conversation_id)
    async with system_tx(auth) as conn:
        usadas = await current_usage(conn, tenant.tenant_id, "twin_messages")
    return {
        "history": [
            {"id": str(mensaje["id"]), "role": mensaje["role"], "content": mensaje["content"]}
            for mensaje in historial
        ],
        "user_turn_count": usadas,
    }


@router.delete("/twins/{candidate_id}/memory")
async def delete_twin_memory(
    candidate_id: str, tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> dict[str, Any]:
    """Borrar la memoria **no** devuelve cuota: el contador vive en `usage_counters`."""
    async with user_tx(auth) as conn:
        conversation_id = await conversations.find_twin(conn, tenant.tenant_id, auth.user_id, candidate_id)
        borrados = 0
        if conversation_id:
            borrados = len(await conversations.messages(conn, tenant.tenant_id, conversation_id))
            await conversations.delete_conversation(conn, tenant.tenant_id, conversation_id)
    return {"status": "success", "deleted": borrados}


# ── Versus AI (Flujo_Versus_AI) ─────────────────────────────────────────────


def _comparison_response(
    fila: dict[str, Any], ventajas: dict[str, list[str]], candidate_a_id: str, cached: bool
) -> dict[str, Any]:
    """La caché puede estar guardada al revés (B contra A): se devuelve en el orden que pidió el cliente."""
    mismo_orden = fila["candidate_a_id"] == candidate_a_id
    ganador = fila["winner_candidate_id"]
    return {
        "winner": None if ganador is None else ("A" if ganador == candidate_a_id else "B"),
        "reason": fila["reason"],
        "advantage_a": ventajas["A"] if mismo_orden else ventajas["B"],
        "advantage_b": ventajas["B"] if mismo_orden else ventajas["A"],
        "verdict": fila["verdict"],
        "comparison_id": fila["id"],
        "cached": cached,
    }


@router.post("/analyze/compare")
async def compare_candidates(
    data: CompareRequest = Body(...),
    tenant: TenantContext = Depends(get_tenant),
    auth: AuthContext = Depends(get_auth),
    gemini: Any = Depends(get_gemini),
    store: Any = Depends(get_pinecone),
    embedder: Any = Depends(get_embedder),
) -> dict[str, Any]:
    if data.candidate_id_a == data.candidate_id_b:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Hay que comparar dos candidatos distintos.")

    async with user_tx(auth) as conn:
        visibles = await (await conn.execute(
            "select id::text as id from public.candidates where tenant_id = %s and id = any(%s::uuid[])",
            (tenant.tenant_id, [data.candidate_id_a, data.candidate_id_b]),
        )).fetchall()
    if len(visibles) != 2:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Uno de los candidatos no existe")

    async with system_tx(auth) as conn:
        template = await get_active_prompt(conn, "versus")
        analisis = await comparisons_repo.current_analyses(
            conn, tenant.tenant_id, [data.candidate_id_a, data.candidate_id_b]
        )
        if len(analisis) != 2:
            raise HTTPException(
                status.HTTP_409_CONFLICT, "Ambos candidatos necesitan un análisis antes de compararse."
            )
        lado_a, lado_b = analisis[data.candidate_id_a], analisis[data.candidate_id_b]
        en_cache = await comparisons_repo.cached(
            conn, tenant_id=tenant.tenant_id, analysis_a=lado_a["analysis_id"],
            analysis_b=lado_b["analysis_id"], prompt_template_id=template.id,
        )
        if en_cache:
            ventajas = await comparisons_repo.advantages(conn, tenant.tenant_id, en_cache["id"])
            return _comparison_response(en_cache, ventajas, data.candidate_id_a, cached=True)

        if not await consume_quota(conn, tenant.tenant_id, "comparisons"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, COMPARISON_QUOTA_DETAIL)
        evidencia = await _retrieve(
            conn, tenant_id=tenant.tenant_id, query=f"{lado_a['inferred_role']} {lado_b['inferred_role']}",
            store=store, embedder=embedder, top_k=VERSUS_TOP_K,
        )

    variables = {}
    for etiqueta, lado in (("a", lado_a), ("b", lado_b)):
        pruebas = rag.evidence_by_candidate(evidencia, lado["candidate_id"])
        variables |= {
            f"candidate_{etiqueta}_name": lado["full_name"],
            f"candidate_{etiqueta}_role": lado["inferred_role"],
            f"candidate_{etiqueta}_score": str(lado["score"]),
            f"candidate_{etiqueta}_skills": rag.skills_text(lado["skills"]),
            f"candidate_{etiqueta}_summary": lado["summary"] + (f"\nEvidencia del CV: {pruebas}" if pruebas else ""),
        }

    try:
        resultado = await gemini.generate(template, variables)
    except GeminiError as error:
        await _log_failed_call(tenant_id=tenant.tenant_id, template=template, error=error, auth=auth)
        raise

    datos = resultado.data or {}
    ganador_letra = str(datos.get("winner", "")).strip().upper()
    winner_candidate_id = {"A": data.candidate_id_a, "B": data.candidate_id_b}.get(ganador_letra)

    async with system_tx(auth) as conn:
        request_id = await ai_requests.log_success(
            conn, tenant_id=tenant.tenant_id, template=template, result=resultado, user_id=auth.user_id
        )
        comparison_id = await comparisons_repo.insert_comparison(
            conn, tenant_id=tenant.tenant_id,
            candidate_a_id=data.candidate_id_a, candidate_b_id=data.candidate_id_b,
            analysis_a_id=lado_a["analysis_id"], analysis_b_id=lado_b["analysis_id"],
            winner_candidate_id=winner_candidate_id, reason=str(datos.get("reason", "")),
            verdict=str(datos.get("verdict", "")), prompt_template_id=template.id, ai_request_id=request_id,
            advantages_a=list(datos.get("advantage_a") or []), advantages_b=list(datos.get("advantage_b") or []),
        )
        if comparison_id is None:
            # Otro pedido simultáneo la insertó primero: se devuelve la suya
            fila = await comparisons_repo.cached(
                conn, tenant_id=tenant.tenant_id, analysis_a=lado_a["analysis_id"],
                analysis_b=lado_b["analysis_id"], prompt_template_id=template.id,
            )
            ventajas = await comparisons_repo.advantages(conn, tenant.tenant_id, fila["id"])
            return _comparison_response(fila, ventajas, data.candidate_id_a, cached=True)
        ventajas = await comparisons_repo.advantages(conn, tenant.tenant_id, comparison_id)

    return _comparison_response(
        {
            "id": comparison_id, "candidate_a_id": data.candidate_id_a, "candidate_b_id": data.candidate_id_b,
            "winner_candidate_id": winner_candidate_id, "reason": str(datos.get("reason", ""))[:200],
            "verdict": str(datos.get("verdict", "")),
        },
        ventajas, data.candidate_id_a, cached=False,
    )
