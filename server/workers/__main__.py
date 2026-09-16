"""Punto de entrada de los workers: `python -m workers [cola ...]`.

Abre el pool con `DATABASE_URL` y arma los clientes desde [[Variables_Entorno]]. Las colas `email_outbox`
y `storage_cleanup` llegan en el checkpoint 5.
"""
import asyncio
import logging
import sys

from core.db import close_pool, open_pool
from core.settings import get_settings
from integrations.embeddings import Embedder
from integrations.gemini import GeminiGateway, create_gemini_client
from integrations.pinecone_store import PineconeStore, create_pinecone_index
from repositories import queues
from workers.ai_scoring import AiScoringHandler
from workers.runner import run_queue
from workers.vector_sync import VectorSyncHandler

logger = logging.getLogger("veebot.workers")
IMPLEMENTED = (queues.VECTOR_SYNC, queues.AI_SCORING)


def _secret(valor) -> str | None:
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
    handlers = {
        queues.VECTOR_SYNC: VectorSyncHandler(PineconeStore(indice) if indice else None, Embedder()),
        queues.AI_SCORING: AiScoringHandler(GeminiGateway(create_gemini_client(_secret(settings.gemini_api_key)))),
    }
    try:
        await asyncio.gather(*(run_queue(cola, handlers[cola]) for cola in colas))
    finally:
        await close_pool()


if __name__ == "__main__":
    pedidas = sys.argv[1:] or list(IMPLEMENTED)
    desconocidas = [cola for cola in pedidas if cola not in IMPLEMENTED]
    if desconocidas:
        raise SystemExit(f"Colas no implementadas todavía: {', '.join(desconocidas)}")
    try:
        asyncio.run(main(pedidas))
    except KeyboardInterrupt:
        pass
