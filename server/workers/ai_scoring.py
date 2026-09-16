"""Worker de la cola `ai_scoring`: scoring de CV con Gemini (Flujo_Scoring).

Reemplaza a `PATCH /candidates/{id}/analysis`, que dejaba que el navegador mandara el score ([[H04_Score_Falsificable]]).
Idempotente: si ya hay análisis vigente de ese documento, no vuelve a llamar a la IA.
"""
import logging
from typing import Any

from core.db import set_stage_reason, system_tx
from domain import rag
from domain.scoring import ScoringRules
from integrations.gemini import GeminiError
from repositories import ai_requests, analyses, chunks as chunks_repo, tenancy
from repositories.prompts import get_active_prompt

logger = logging.getLogger("veebot.workers.ai_scoring")

CV_TEXT_CHARS = 6000
RETRYABLE_STATUSES = frozenset({"rate_limited", "timeout"})


class AiScoringHandler:
    def __init__(self, gemini: Any) -> None:
        self._gemini = gemini

    async def __call__(self, message: dict[str, Any]) -> None:
        tenant_id = message.get("tenant_id")
        candidate_id = message.get("candidate_id")
        document_id = message.get("document_id")
        if not (tenant_id and candidate_id and document_id):
            logger.error("Mensaje de ai_scoring incompleto")
            return

        async with system_tx() as conn:
            if await analyses.current_for_document(conn, tenant_id, candidate_id, document_id):
                return  # ya analizado: mensaje repetido
            ajustes = await tenancy.settings(conn, tenant_id)
            if ajustes is None:
                logger.error("Tenant sin settings: %s", tenant_id)
                return
            template = await get_active_prompt(conn, "cv_scoring")
            texto = await chunks_repo.document_text(conn, tenant_id, candidate_id)
        if not (texto or "").strip():
            logger.warning("Documento sin texto extraído: %s", document_id)
            return

        reglas = ScoringRules(
            min_score_threshold=ajustes["min_score_threshold"],
            medium_band_width=ajustes["medium_band_width"],
            auto_reject_enabled=ajustes["auto_reject_enabled"],
        )
        try:
            resultado = await self._gemini.generate(template, {"cv_text": rag.truncate(texto, CV_TEXT_CHARS)})
        except GeminiError as error:
            async with system_tx() as conn:
                await ai_requests.log_failure(
                    conn, tenant_id=tenant_id, template=template, error=error, candidate_id=candidate_id
                )
            if error.request_status in RETRYABLE_STATUSES:
                raise  # vuelve a la cola
            logger.error("Scoring descartado (%s) para %s", error.code, candidate_id)
            return

        datos = resultado.data or {}
        score = max(0, min(100, int(datos.get("score") or 0)))
        fit_tier = reglas.fit_tier(score)
        auto_rejected = reglas.auto_rejected(fit_tier)

        async with system_tx() as conn:
            request_id = await ai_requests.log_success(
                conn, tenant_id=tenant_id, template=template, result=resultado, candidate_id=candidate_id
            )
            analysis_id = await analyses.insert_analysis(
                conn, tenant_id=tenant_id, candidate_id=candidate_id, document_id=document_id,
                ai_request_id=request_id, prompt_template_id=template.id,
                inferred_role=str(datos.get("role") or "Sin determinar"),
                score=score, summary=str(datos.get("summary") or ""), fit_tier=fit_tier,
                threshold_snapshot=reglas.min_score_threshold, auto_rejected=auto_rejected,
                score_breakdown=datos.get("score_breakdown"), raw_response=datos,
            )
            await analyses.replace_skills(
                conn, tenant_id=tenant_id, candidate_id=candidate_id, analysis_id=analysis_id,
                skills=[str(skill) for skill in (datos.get("skills") or [])],
            )
            if auto_rejected:
                await set_stage_reason(conn, "auto_reject")
                await conn.execute(
                    "update public.candidates set pipeline_stage = 'auto_rejected' "
                    "where tenant_id = %s and id = %s",
                    (tenant_id, candidate_id),
                )
        logger.info("Candidato %s analizado: score %s (%s)", candidate_id, score, fit_tier)
