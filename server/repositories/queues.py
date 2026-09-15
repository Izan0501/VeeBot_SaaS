"""Colas pgmq (Colas_pgmq). Solo con `system_tx`: `pgmq` no se expone por la API."""
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from psycopg import AsyncConnection
from psycopg.types.json import Jsonb

VECTOR_SYNC = "vector_sync"
AI_SCORING = "ai_scoring"
EMAIL_OUTBOX = "email_outbox"
STORAGE_CLEANUP = "storage_cleanup"
QUEUES = frozenset({VECTOR_SYNC, AI_SCORING, EMAIL_OUTBOX, STORAGE_CLEANUP})


@dataclass(frozen=True)
class QueueMessage:
    msg_id: int
    read_ct: int
    enqueued_at: datetime
    message: dict[str, Any]


def _known(queue: str) -> str:
    if queue not in QUEUES:
        raise ValueError(f"cola desconocida: {queue}")
    return queue


async def send(conn: AsyncConnection, queue: str, message: dict[str, Any], *, delay_seconds: int = 0) -> int:
    queue = _known(queue)
    row = await (await conn.execute(
        "select pgmq.send(%s::text, %s::jsonb, %s::integer) as msg_id",
        (queue, Jsonb(message), delay_seconds),
    )).fetchone()
    return int(row["msg_id"])


async def read(
    conn: AsyncConnection, queue: str, *, visibility_seconds: int = 60, batch_size: int = 10
) -> list[QueueMessage]:
    queue = _known(queue)
    rows = await (await conn.execute(
        "select msg_id, read_ct, enqueued_at, message from pgmq.read(%s::text, %s::integer, %s::integer)",
        (queue, visibility_seconds, batch_size),
    )).fetchall()
    return [QueueMessage(**row) for row in rows]


async def archive(conn: AsyncConnection, queue: str, msg_id: int) -> bool:
    queue = _known(queue)
    row = await (await conn.execute("select pgmq.archive(%s::text, %s::bigint) as ok", (queue, msg_id))).fetchone()
    return bool(row["ok"])


async def delete(conn: AsyncConnection, queue: str, msg_id: int) -> bool:
    queue = _known(queue)
    row = await (await conn.execute("select pgmq.delete(%s::text, %s::bigint) as ok", (queue, msg_id))).fetchone()
    return bool(row["ok"])


async def set_visibility(conn: AsyncConnection, queue: str, msg_id: int, seconds: int) -> None:
    queue = _known(queue)
    await conn.execute("select pgmq.set_vt(%s::text, %s::bigint, %s::integer)", (queue, msg_id, seconds))
