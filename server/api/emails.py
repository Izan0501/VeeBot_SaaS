"""Plantillas y envío de emails (Flujo_Emails).

El envío es asíncrono: la petición deja el mensaje en `email_messages` (`queued`) y encola
`email_outbox`; el worker habla con SMTP. Así el cambio de etapa, la entrevista y el registro del envío
quedan en una sola transacción, y un SMTP caído no pierde el email.
"""
import logging
from typing import Any

from fastapi import APIRouter, Body, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field

from api.deps import get_smtp
from core.auth import get_auth
from core.context import AuthContext, TenantContext
from core.db import set_stage_reason, system_tx, user_tx
from core.tenancy import get_tenant, require_admin, require_writer
from domain import email_render
from integrations.smtp import SmtpError
from repositories import emails as repo, queues
from repositories.quota import consume_quota

logger = logging.getLogger("veebot.emails")
router = APIRouter(tags=["Emails"])

# El frontend usa `interview`; en la base la clave es `interview_invitation`
LEGACY_KEYS = {"interview": "interview_invitation", "rejection": "rejection"}
DB_KEYS = {valor: clave for clave, valor in LEGACY_KEYS.items()}
LEGACY_STAGES = {"Entrevista": "interview", "Rechazado": "rejected"}
TEMPLATE_STAGES = {"interview_invitation": "interview", "rejection": "rejected"}
STAGE_REASONS = {"interview": "email_interview", "rejected": "email_rejection"}

EMAIL_QUOTA_DETAIL = "Función Premium."
REPORT_QUOTA_DETAIL = "Función exclusiva para usuarios Premium (Plan $29/mes)."


class EmailTemplateUpdate(BaseModel):
    templates: dict[str, dict[str, str]]


class SendTemplateRequest(BaseModel):
    candidate_id: str
    template_type: str
    email: EmailStr | None = None
    status: str | None = None


class ReportRequest(BaseModel):
    candidate_id: str
    target_email: EmailStr


class ContactFormRequest(BaseModel):
    firstName: str = Field(min_length=1, max_length=100)
    lastName: str = Field(min_length=1, max_length=100)
    email: EmailStr
    message: str = Field(min_length=1, max_length=5000)


def _variables(candidato: dict[str, Any], tenant: TenantContext) -> dict[str, str]:
    return {
        "name": candidato["full_name"],
        "role": candidato.get("inferred_role") or "Postulante",
        "score": str(candidato.get("score") or 0),
        "skills": ", ".join(candidato.get("skills") or []) or "sin skills registradas",
        "summary": candidato.get("summary") or "Sin resumen.",
        "company": tenant.name,  # antes era el valor fijo "VeeBot Corp"
    }


@router.get("/settings/templates")
async def get_templates(
    tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> dict[str, dict[str, str]]:
    """Forma legacy: la plantilla del tenant o, si no tiene, la del sistema."""
    async with user_tx(auth) as conn:
        plantillas = await repo.templates(conn, tenant.tenant_id)
    return {
        legacy: {"subject": plantillas[clave]["subject"], "body": plantillas[clave]["body_text"]}
        for legacy, clave in LEGACY_KEYS.items()
        if clave in plantillas
    }


@router.post("/settings/templates")
async def save_templates(
    data: EmailTemplateUpdate, tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> dict[str, str]:
    pedidas = {
        LEGACY_KEYS[clave]: valor for clave, valor in data.templates.items() if clave in LEGACY_KEYS
    }
    if not pedidas:
        raise HTTPException(400, "No se reconoció ninguna plantilla ('rejection' o 'interview').")
    async with user_tx(auth) as conn:
        for clave, valor in pedidas.items():
            asunto, cuerpo = valor.get("subject"), valor.get("body")
            if not asunto or not cuerpo:
                raise HTTPException(422, f"La plantilla '{DB_KEYS[clave]}' necesita asunto y cuerpo.")
            guardada = await repo.upsert_template(
                conn, tenant_id=tenant.tenant_id, template_key=clave, subject=asunto, body_text=cuerpo
            )
            if guardada is None:
                raise HTTPException(
                    status.HTTP_403_FORBIDDEN, "Tu rol en este tenant no permite editar las plantillas."
                )
    return {"message": "Plantillas guardadas correctamente"}


@router.post("/email/send-candidate")
async def send_candidate_email(
    data: SendTemplateRequest,
    tenant: TenantContext = Depends(require_writer),
    auth: AuthContext = Depends(get_auth),
) -> dict[str, Any]:
    clave = LEGACY_KEYS.get(data.template_type, data.template_type)
    if clave not in TEMPLATE_STAGES:
        raise HTTPException(400, "Plantilla no encontrada")

    async with user_tx(auth) as conn:
        candidato = await repo.candidate_for_email(conn, tenant.tenant_id, data.candidate_id)
    if candidato is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Candidato no encontrado")

    destino = data.email or candidato.get("email") or auth.email
    if not destino:
        raise HTTPException(422, "No hay una dirección de destino para este candidato.")
    al_reclutador = not (data.email or candidato.get("email"))
    etapa = LEGACY_STAGES.get(data.status or "") or TEMPLATE_STAGES[clave]

    async with system_tx(auth) as conn:
        if not await consume_quota(conn, tenant.tenant_id, "emails_sent"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, EMAIL_QUOTA_DETAIL)
        plantilla = await repo.template(conn, tenant.tenant_id, clave)
        if plantilla is None:
            raise HTTPException(400, "Plantilla no encontrada")
        render = email_render.render_template(
            plantilla["subject"], plantilla["body_text"], _variables(candidato, tenant)
        )
        cuerpo = email_render.wrap_html(
            email_render.candidate_rows(
                body_html=render.body_html, candidate_name=candidato["full_name"],
                role=candidato.get("inferred_role") or "", score=candidato.get("score"),
            )
        )
        interview_id = None
        if clave == "interview_invitation":
            interview_id = await repo.insert_interview(
                conn, tenant_id=tenant.tenant_id, candidate_id=data.candidate_id
            )
        email_message_id = await repo.insert_message(
            conn, tenant_id=tenant.tenant_id, to_email=destino, subject_rendered=render.subject,
            body_html_rendered=cuerpo, template_id=plantilla["id"], template_version=plantilla["version"],
            candidate_id=data.candidate_id, interview_id=interview_id, fallback_to_sender=al_reclutador,
        )
        # El motivo y el email quedan en el historial de etapas (trigger R1)
        await set_stage_reason(conn, STAGE_REASONS[etapa], email_message_id)
        await conn.execute(
            "update public.candidates set pipeline_stage = %s::public.pipeline_stage "
            "where tenant_id = %s and id = %s",
            (etapa, tenant.tenant_id, data.candidate_id),
        )
        await queues.send(conn, queues.EMAIL_OUTBOX, {
            "tenant_id": tenant.tenant_id, "email_message_id": email_message_id,
        })
    return {
        "message": f"Correo en cola para {destino}",
        "email_message_id": email_message_id,
        "fallback_to_sender": al_reclutador,
    }


@router.post("/premium/send-report")
async def send_premium_report(
    data: ReportRequest,
    tenant: TenantContext = Depends(require_admin),
    auth: AuthContext = Depends(get_auth),
) -> dict[str, Any]:
    async with user_tx(auth) as conn:
        candidato = await repo.candidate_for_email(conn, tenant.tenant_id, data.candidate_id)
    if candidato is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Candidato no encontrado")
    if candidato.get("score") is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "El candidato todavía no tiene análisis.")

    async with system_tx(auth) as conn:
        if not await consume_quota(conn, tenant.tenant_id, "emails_sent"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, REPORT_QUOTA_DETAIL)
        plantilla = await repo.template(conn, tenant.tenant_id, "talent_report")
        if plantilla is None:
            raise HTTPException(500, "Falta la plantilla del reporte de talento.")
        variables = _variables(candidato, tenant)
        render = email_render.render_template(plantilla["subject"], plantilla["body_text"], variables)
        cuerpo = email_render.wrap_html(
            email_render.report_rows(
                candidate_name=candidato["full_name"], role=candidato.get("inferred_role") or "",
                score=int(candidato.get("score") or 0), skills=candidato.get("skills") or [],
                summary=candidato.get("summary") or "Sin resumen.",
            ),
            footer_note=(
                "Reporte generado por <strong style='color:#6366f1;'>VeeBot AI</strong>. "
                "Solo para uso interno del equipo de reclutamiento."
            ),
        )
        email_message_id = await repo.insert_message(
            conn, tenant_id=tenant.tenant_id, to_email=str(data.target_email), subject_rendered=render.subject,
            body_html_rendered=cuerpo, template_id=plantilla["id"], template_version=plantilla["version"],
            candidate_id=data.candidate_id,
        )
        await queues.send(conn, queues.EMAIL_OUTBOX, {
            "tenant_id": tenant.tenant_id, "email_message_id": email_message_id,
        })
    return {"message": "Reporte enviado exitosamente", "email_message_id": email_message_id}


@router.post("/contact")
async def contact_support(
    data: ContactFormRequest = Body(...), smtp: Any = Depends(get_smtp)
) -> dict[str, str]:
    """Endpoint público. El aviso no va por `email_messages`, que exige tenant: se envía en el momento."""
    async with system_tx() as conn:
        await repo.insert_contact_submission(
            conn, first_name=data.firstName, last_name=data.lastName, email=str(data.email), message=data.message
        )
    if smtp.configured:
        cuerpo = email_render.wrap_html(
            email_render.contact_rows(
                first_name=data.firstName, last_name=data.lastName, email=str(data.email), message=data.message
            ),
            footer_note=(
                "Mensaje recibido a través del formulario de contacto de "
                "<strong style='color:#6366f1;'>VeeBot AI</strong>."
            ),
        )
        try:
            await smtp.send(
                to=smtp.sender_email,
                subject=f"Nuevo mensaje de contacto: {data.firstName} {data.lastName}",
                html_body=cuerpo,
                from_name="VeeBot Contact Form",
            )
        except SmtpError:
            # El mensaje ya está guardado: no se pierde aunque falle el aviso
            logger.exception("No se pudo avisar por SMTP del formulario de contacto")
    return {"message": "Mensaje enviado al soporte"}
