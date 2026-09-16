"""Plantillas, outbox de emails, entrevistas y formulario de contacto (Flujo_Emails).

Las plantillas se leen y escriben con `user_tx` (la RLS limita la escritura a owner/admin y solo sobre
las del tenant). `email_messages`, `interviews` desde el flujo de email y `platform.contact_submissions`
son escritura de backend: van con `system_tx`.
"""
from datetime import datetime
from typing import Any

from psycopg import AsyncConnection
from psycopg.types.json import Jsonb

SYSTEM_LOCALE = "es"
TEMPLATE_KEYS = ("interview_invitation", "rejection", "talent_report")

# Una plantilla por clave: la del tenant si existe, y si no la del sistema (tenant_id null)
_TEMPLATES_SQL = """
select distinct on (template_key)
       id::text as id, template_key, subject, body_text, version, allowed_variables,
       tenant_id is null as is_system
from public.email_templates
where is_active
  and locale = %(locale)s
  and (tenant_id = %(tenant_id)s or tenant_id is null)
order by template_key, (tenant_id is null)
"""

_UPSERT_TEMPLATE_SQL = """
insert into public.email_templates (tenant_id, template_key, locale, subject, body_text)
values (%(tenant_id)s::uuid, %(template_key)s, %(locale)s, %(subject)s, %(body_text)s)
on conflict (tenant_id, template_key, locale)
do update set subject = excluded.subject, body_text = excluded.body_text,
              version = public.email_templates.version + 1
returning id::text as id, version
"""

_INSERT_MESSAGE_SQL = """
insert into public.email_messages (
  tenant_id, template_id, template_version, candidate_id, interview_id, sent_by, to_email,
  fallback_to_sender, subject_rendered, body_html_rendered
) values (
  %(tenant_id)s::uuid, %(template_id)s::uuid, %(template_version)s, %(candidate_id)s::uuid,
  %(interview_id)s::uuid, (select auth.uid()), %(to_email)s, %(fallback_to_sender)s,
  %(subject_rendered)s, %(body_html_rendered)s
)
returning id::text as id
"""

# Reclamo idempotente: si otro worker ya lo tomó o ya se envió, no devuelve fila
_CLAIM_SQL = """
update public.email_messages
set status = 'sending', attempts = attempts + 1
where id = %s::uuid and status in ('queued', 'failed')
returning id::text as id, to_email::text as to_email, subject_rendered, body_html_rendered, attempts
"""

_CANDIDATE_SQL = """
select id::text as id, full_name, email::text as email, inferred_role, score, summary, skills
from public.v_candidate_list
where tenant_id = %s and id = %s
"""


async def templates(conn: AsyncConnection, tenant_id: str, locale: str = SYSTEM_LOCALE) -> dict[str, dict[str, Any]]:
    filas = await (await conn.execute(_TEMPLATES_SQL, {"tenant_id": tenant_id, "locale": locale})).fetchall()
    return {fila["template_key"]: fila for fila in filas}


async def template(
    conn: AsyncConnection, tenant_id: str, template_key: str, locale: str = SYSTEM_LOCALE
) -> dict[str, Any] | None:
    return (await templates(conn, tenant_id, locale)).get(template_key)


async def upsert_template(
    conn: AsyncConnection,
    *,
    tenant_id: str,
    template_key: str,
    subject: str,
    body_text: str,
    locale: str = SYSTEM_LOCALE,
) -> dict[str, Any] | None:
    """`None` = la RLS no dejó escribir (no es owner/admin del tenant)."""
    return await (await conn.execute(_UPSERT_TEMPLATE_SQL, {
        "tenant_id": tenant_id, "template_key": template_key, "locale": locale,
        "subject": subject, "body_text": body_text,
    })).fetchone()


async def candidate_for_email(conn: AsyncConnection, tenant_id: str, candidate_id: str) -> dict[str, Any] | None:
    return await (await conn.execute(_CANDIDATE_SQL, (tenant_id, candidate_id))).fetchone()


async def insert_interview(
    conn: AsyncConnection, *, tenant_id: str, candidate_id: str, interview_type: str = "screening"
) -> str:
    row = await (await conn.execute(
        "insert into public.interviews (tenant_id, candidate_id, interview_type, scheduled_by) "
        "values (%s::uuid, %s::uuid, %s, (select auth.uid())) returning id::text as id",
        (tenant_id, candidate_id, interview_type),
    )).fetchone()
    return row["id"]


async def insert_message(
    conn: AsyncConnection,
    *,
    tenant_id: str,
    to_email: str,
    subject_rendered: str,
    body_html_rendered: str,
    template_id: str | None = None,
    template_version: int | None = None,
    candidate_id: str | None = None,
    interview_id: str | None = None,
    fallback_to_sender: bool = False,
) -> str:
    row = await (await conn.execute(_INSERT_MESSAGE_SQL, {
        "tenant_id": tenant_id, "template_id": template_id, "template_version": template_version,
        "candidate_id": candidate_id, "interview_id": interview_id, "to_email": to_email,
        "fallback_to_sender": fallback_to_sender, "subject_rendered": subject_rendered,
        "body_html_rendered": body_html_rendered,
    })).fetchone()
    return row["id"]


async def claim_for_sending(conn: AsyncConnection, email_message_id: str) -> dict[str, Any] | None:
    return await (await conn.execute(_CLAIM_SQL, (email_message_id,))).fetchone()


async def mark_sent(conn: AsyncConnection, email_message_id: str, provider_message_id: str | None) -> None:
    await conn.execute(
        "update public.email_messages set status = 'sent', sent_at = now(), provider_message_id = %s, "
        "last_error = null where id = %s::uuid",
        (provider_message_id, email_message_id),
    )


async def mark_failed(conn: AsyncConnection, email_message_id: str, error: str) -> None:
    await conn.execute(
        "update public.email_messages set status = 'failed', last_error = %s where id = %s::uuid",
        (error[:500], email_message_id),
    )


async def insert_contact_submission(
    conn: AsyncConnection, *, first_name: str, last_name: str, email: str, message: str
) -> int:
    """`platform.contact_submissions` no pertenece a ningún tenant: solo backend."""
    row = await (await conn.execute(
        "insert into platform.contact_submissions (first_name, last_name, email, message) "
        "values (%s, %s, %s, %s) returning id",
        (first_name[:100], last_name[:100], email, message[:5000]),
    )).fetchone()
    return row["id"]


def period_end(value: Any) -> datetime | None:
    """Fechas ISO de la pasarela; `None` si viene vacía o inválida."""
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None


def as_jsonb(payload: dict[str, Any]) -> Jsonb:
    return Jsonb(payload)
