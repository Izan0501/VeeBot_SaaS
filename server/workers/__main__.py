"""Punto de entrada de los workers: `python -m workers [cola ...]`.

Abre el pool con `DATABASE_URL` y arma los clientes desde [[Variables_Entorno]]. Sin todas las colas
pedidas, corre solo las indicadas; sin argumentos, todas.
"""
import asyncio
import logging
import sys

import httpx
from pydantic import SecretStr

from core.db import close_pool, open_pool
from core.settings import get_settings
from integrations.ai_router import AiRouter
from integrations.embeddings import Embedder
from integrations.gemini import GeminiGateway, create_gemini_client
from integrations.groq import GroqGateway
from integrations.pinecone_store import PineconeStore, create_pinecone_index
from integrations.smtp import SmtpSender
from integrations.storage import StorageClient
from repositories import queues
from workers.ai_scoring import AiScoringHandler
from workers.email_outbox import EmailOutboxHandler
from workers.runner import run_queue
from workers.storage_cleanup import StorageCleanupHandler
from workers.vector_sync import VectorSyncHandler

logger = logging.getLogger("veebot.workers")
IMPLEMENTED = (queues.VECTOR_SYNC, queues.AI_SCORING, queues.EMAIL_OUTBOX, queues.STORAGE_CLEANUP)
HTTP_TIMEOUT_SECONDS = 30.0


def _secret(valor: SecretStr | None) -> str | None:
    return valor.get_secret_value() if valor is not None else None


async def main(colas: list[str]) -> None:
    logging.basicConfig(level=logging.INFO)
    settings = get_settings()
    await open_pool(
        settings.database_url.get_secret_value(),
        min_size=settings.db_pool_min_size,
        max_size=settings.db_pool_max_size,
    )
    indice = create_pinecone_index(_secret(settings.pinecone_api_key), settings.pinecone_index_name)
    if indice is None:
        logger.warning("Sin PINECONE_API_KEY o índice: los chunks quedarán en failed")
    smtp = SmtpSender(settings.smtp_email, _secret(settings.smtp_password))
    if not smtp.configured:
        logger.warning("Sin SMTP_EMAIL/SMTP_PASSWORD: los emails quedarán en failed")
    if not (settings.gemini_api_key or settings.groq_api_key):
        logger.warning("Sin GEMINI_API_KEY ni GROQ_API_KEY: el scoring no va a poder correr")
    try:
        async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS) as http:
            handlers = {
                queues.VECTOR_SYNC: VectorSyncHandler(PineconeStore(indice) if indice else None, Embedder()),
                queues.AI_SCORING: AiScoringHandler(AiRouter({
                    "google": GeminiGateway(create_gemini_client(_secret(settings.gemini_api_key))),
                    "groq": GroqGateway(
                        http, _secret(settings.groq_api_key), api_url=settings.groq_api_url
                    ),
                })),
                queues.EMAIL_OUTBOX: EmailOutboxHandler(smtp),
                queues.STORAGE_CLEANUP: StorageCleanupHandler(
                    StorageClient(http, settings.storage_url, settings.supabase_secret_key.get_secret_value())
                ),
            }
            logger.info("Escuchando colas: %s", ", ".join(colas))
            # `return_exceptions`: si una cola termina por un error inesperado, las otras siguen
            # consumiendo. Sin esto, un fallo en cualquiera mataba el proceso completo.
            resultados = await asyncio.gather(
                *(run_queue(cola, handlers[cola]) for cola in colas), return_exceptions=True
            )
            for cola, resultado in zip(colas, resultados, strict=True):
                if isinstance(resultado, BaseException):
                    logger.error("La cola %s terminó con error: %r", cola, resultado)
    finally:
        await close_pool()


if __name__ == "__main__":
    pedidas = sys.argv[1:] or list(IMPLEMENTED)
    desconocidas = [cola for cola in pedidas if cola not in IMPLEMENTED]
    if desconocidas:
        raise SystemExit(f"Colas desconocidas: {', '.join(desconocidas)}")
    try:
        asyncio.run(main(pedidas))
    except KeyboardInterrupt:
        pass
