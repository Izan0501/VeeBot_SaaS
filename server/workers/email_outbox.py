"""Worker de la cola `email_outbox`: envía lo que quedó `queued` (Flujo_Emails).

El reclamo (`queued`/`failed` → `sending`) es una sola sentencia: si dos workers leen el mismo mensaje,
solo uno lo envía. Tras `MAX_ATTEMPTS` se archiva para no reintentar para siempre.
"""
import logging
from typing import Any

from core.db import system_tx
from integrations.smtp import SmtpError
from repositories import emails as repo

logger = logging.getLogger("veebot.workers.email_outbox")

MAX_ATTEMPTS = 3
NOT_CONFIGURED = "smtp no configurado"


class EmailOutboxHandler:
    def __init__(self, smtp: Any) -> None:
        self._smtp = smtp

    async def __call__(self, message: dict[str, Any]) -> None:
        email_message_id = message.get("email_message_id")
        if not email_message_id:
            logger.error("Mensaje de email_outbox sin email_message_id")
            return

        async with system_tx() as conn:
            pendiente = await repo.claim_for_sending(conn, str(email_message_id))
        if pendiente is None:
            return  # ya enviado o tomado por otro worker

        if not self._smtp.configured:
            async with system_tx() as conn:
                await repo.mark_failed(conn, pendiente["id"], NOT_CONFIGURED)
            logger.warning("Sin SMTP: el email %s queda en failed", pendiente["id"])
            return

        try:
            provider_message_id = await self._smtp.send(
                to=pendiente["to_email"],
                subject=pendiente["subject_rendered"],
                html_body=pendiente["body_html_rendered"],
                from_name="VeeBot Recruiting",
            )
        except SmtpError as exc:
            async with system_tx() as conn:
                await repo.mark_failed(conn, pendiente["id"], exc.detail)
            if pendiente["attempts"] < MAX_ATTEMPTS:
                raise  # vuelve a la cola
            logger.error("Email %s abandonado tras %s intentos", pendiente["id"], pendiente["attempts"])
            return

        async with system_tx() as conn:
            await repo.mark_sent(conn, pendiente["id"], provider_message_id)
        logger.info("Email %s enviado", pendiente["id"])
