"""Envío por SMTP (Gmail hasta `feature/email-provider`, ver Flujo_Emails).

`smtplib` es síncrono y bloquea: el worker lo llama con `asyncio.to_thread`. Nunca se registran
credenciales ni el cuerpo del mensaje.
"""
import asyncio
import logging
import smtplib
from email.message import EmailMessage
from email.utils import make_msgid

from core.errors import ServiceError

logger = logging.getLogger("veebot.smtp")

DEFAULT_HOST = "smtp.gmail.com"
DEFAULT_PORT = 587
PROVIDER = "smtp_gmail"  # igual que el default de email_messages.provider


class SmtpError(ServiceError):
    """Falla de envío con un `detail` seguro para el cliente."""


class SmtpSender:
    def __init__(
        self,
        email: str | None,
        password: str | None,
        *,
        host: str = DEFAULT_HOST,
        port: int = DEFAULT_PORT,
        timeout: float = 20.0,
    ) -> None:
        self._email = email
        self._password = password
        self._host = host
        self._port = port
        self._timeout = timeout

    @property
    def configured(self) -> bool:
        return bool(self._email and self._password)

    @property
    def sender_email(self) -> str | None:
        return self._email

    async def send(self, *, to: str, subject: str, html_body: str, from_name: str = "VeeBot AI") -> str:
        """Devuelve el `Message-ID` enviado, que se guarda como `provider_message_id`."""
        if not self.configured:
            raise SmtpError("El envío de emails no está configurado en el servidor.", 503, code="not_configured")
        message = EmailMessage()
        message["From"] = f"{from_name} <{self._email}>"
        message["To"] = to
        message["Subject"] = subject
        message_id = make_msgid(domain="veebot.ai")
        message["Message-ID"] = message_id
        message.set_content("Este mensaje requiere un cliente compatible con HTML.")
        message.add_alternative(html_body, subtype="html")
        await asyncio.to_thread(self._send_sync, message)
        return message_id

    def _send_sync(self, message: EmailMessage) -> None:
        try:
            with smtplib.SMTP(self._host, self._port, timeout=self._timeout) as server:
                server.starttls()
                server.login(self._email, self._password)
                server.send_message(message)
        except smtplib.SMTPAuthenticationError as exc:
            raise SmtpError("El servidor de correo rechazó las credenciales.", 502, code="auth") from exc
        except (smtplib.SMTPException, OSError) as exc:
            logger.warning("Falló el envío SMTP: %s", type(exc).__name__)
            raise SmtpError("Error de conexión con el servidor de correo", 502, code="smtp") from exc
