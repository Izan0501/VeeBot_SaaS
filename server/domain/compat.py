"""Formas legacy que espera el frontend actual (Contrato_API_Compat).

Aquí vive todo el "disfraz": el resto del backend trabaja con el modelo nuevo y solo estas funciones
traducen a las claves que hoy leen las pantallas. Cuando el frontend migre, se borra este módulo.
"""
from datetime import datetime
from typing import Any

LEGACY_DATE_FORMAT = "%d/%m %H:%M"  # sin año, como hoy (H14_Fechas_Sin_Anio)
PENDING_ROLE = "Pendiente de análisis"
PENDING_STATUS = "pending_analysis"
EXTRACTION_FAILED_STATUS = "Error de extracción"
AGENCY_PLAN = "agency"

FIT_TIER_LABELS = {"high": "Alto Potencial", "medium": "Medio Potencial", "low": "Bajo Potencial"}
STAGE_LABELS = {"rejected": "Rechazado", "interview": "Entrevista"}


def legacy_status(row: dict[str, Any]) -> str:
    """Inverso de Mapeo_Mongo_SQL: gana la primera regla que se cumple."""
    if row.get("pipeline_stage") == "auto_rejected" or row.get("auto_rejected"):
        return "Rechazado Automático"
    if row.get("pipeline_stage") in STAGE_LABELS:
        return STAGE_LABELS[row["pipeline_stage"]]
    if row.get("analysis_id") is None:
        return EXTRACTION_FAILED_STATUS if row.get("processing_status") == "extraction_failed" else PENDING_STATUS
    return FIT_TIER_LABELS.get(row.get("fit_tier"), PENDING_STATUS)


def legacy_date(value: datetime | None) -> str:
    return value.strftime(LEGACY_DATE_FORMAT) if value else ""


def legacy_role(plan_id: str | None) -> str:
    """La UI habilita funciones con este campo, así que refleja el plan y no el rol (H17)."""
    return "Premium" if plan_id == AGENCY_PLAN else "Free"


def candidate_list_item(row: dict[str, Any]) -> dict[str, Any]:
    created_at = row.get("created_at")
    return {
        # Claves que ya consume el frontend
        "id": row["id"],
        "name": row["full_name"],
        "role": row.get("inferred_role") or PENDING_ROLE,
        "score": row.get("score") or 0,
        "status": legacy_status(row),
        "date": legacy_date(created_at),
        "summary": row.get("summary") or "",
        "skills": row.get("skills") or [],
        "email": row.get("email"),
        # Claves nuevas: el frontend actual las ignora
        "created_at": created_at.isoformat() if created_at else None,
        "fit_tier": row.get("fit_tier"),
        "pipeline_stage": row.get("pipeline_stage"),
        "processing_status": row.get("processing_status"),
        "analyzed_at": row["analyzed_at"].isoformat() if row.get("analyzed_at") else None,
        "auto_rejected": bool(row.get("auto_rejected")),
    }


def candidate_detail(row: dict[str, Any]) -> dict[str, Any]:
    """El Digital Twin del frontend espera `text` con el CV completo (H08)."""
    item = candidate_list_item(row)
    return {
        "id": item["id"],
        "name": item["name"],
        "role": row.get("inferred_role") or "",
        "score": item["score"],
        "summary": item["summary"],
        "skills": item["skills"],
        "text": row.get("extracted_text") or item["summary"] or "Sin información del CV.",
        "status": item["status"],
        "created_at": item["created_at"],
        "pipeline_stage": item["pipeline_stage"],
        "processing_status": item["processing_status"],
    }
