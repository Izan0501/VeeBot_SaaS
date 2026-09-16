"""Bucle genérico de consumo de una cola pgmq (Colas_pgmq).

Un handler que falla no corta el bucle: el mensaje vuelve a estar visible y se reintenta. A partir de
`MAX_READ_CT` lecturas se archiva y se registra el error, para que un mensaje envenenado no gire para siempre.
"""
import asyncio
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

from core.db import system_tx
from repositories import queues

logger = logging.getLogger("veebot.workers")

MAX_READ_CT = 5
VISIBILITY_SECONDS = 60
BATCH_SIZE = 10
IDLE_SLEEP_SECONDS = 2.0

Handler = Callable[[dict[str, Any]], Awaitable[None]]


@dataclass
class QueueStats:
    read: int = 0
    archived: int = 0
    retried: int = 0
    abandoned: int = 0
    errors: list[str] = field(default_factory=list)


async def drain_once(
    queue: str,
    handler: Handler,
    *,
    batch_size: int = BATCH_SIZE,
    visibility_seconds: int = VISIBILITY_SECONDS,
    stats: QueueStats | None = None,
) -> QueueStats:
    """Procesa un lote. Devuelve las estadísticas, que es lo que usan los tests."""
    stats = stats or QueueStats()
    async with system_tx() as conn:
        lote = await queues.read(conn, queue, visibility_seconds=visibility_seconds, batch_size=batch_size)
    stats.read += len(lote)
    for mensaje in lote:
        if mensaje.read_ct > MAX_READ_CT:
            logger.error("Mensaje abandonado en %s tras %s intentos: %s", queue, mensaje.read_ct, mensaje.msg_id)
            stats.abandoned += 1
            await _archive(queue, mensaje.msg_id)
            continue
        try:
            await handler(mensaje.message)
        except Exception as exc:
            logger.exception("Falló un mensaje de %s (se reintentará)", queue)
            stats.retried += 1
            stats.errors.append(f"{type(exc).__name__}: {exc}")
            continue
        await _archive(queue, mensaje.msg_id)
        stats.archived += 1
    return stats


async def run_queue(
    queue: str,
    handler: Handler,
    *,
    batch_size: int = BATCH_SIZE,
    visibility_seconds: int = VISIBILITY_SECONDS,
    idle_sleep: float = IDLE_SLEEP_SECONDS,
    max_batches: int | None = None,
) -> QueueStats:
    """Bucle infinito salvo que se pase `max_batches` (lo usan los tests)."""
    stats = QueueStats()
    lotes = 0
    while max_batches is None or lotes < max_batches:
        antes = stats.read
        await drain_once(
            queue, handler, batch_size=batch_size, visibility_seconds=visibility_seconds, stats=stats
        )
        lotes += 1
        if stats.read == antes:
            if max_batches is not None:
                break
            await asyncio.sleep(idle_sleep)
    return stats


async def _archive(queue: str, msg_id: int) -> None:
    try:
        async with system_tx() as conn:
            await queues.archive(conn, queue, msg_id)
    except Exception:
        logger.exception("No se pudo archivar el mensaje %s de %s", msg_id, queue)
