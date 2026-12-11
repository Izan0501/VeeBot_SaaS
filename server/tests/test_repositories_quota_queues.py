"""Cuota atómica bajo concurrencia y ciclo de vida de mensajes pgmq."""
import asyncio
import uuid

import pytest

from core.db import system_tx
from repositories import queues
from repositories.quota import consume_quota, current_plan, current_usage

pytestmark = pytest.mark.asyncio(loop_scope="session")


async def test_consume_quota_concurrente_respeta_el_limite(user_factory):
    user = await user_factory()

    async def consume_once() -> bool:
        async with system_tx() as conn:
            return await consume_quota(conn, user.tenant_id, "twin_messages")

    results = await asyncio.gather(*(consume_once() for _ in range(10)))
    assert results.count(True) == 3
    async with system_tx() as conn:
        assert await current_plan(conn, user.tenant_id) == "starter"
        assert await current_usage(conn, user.tenant_id, "twin_messages") == 3
        assert await current_usage(conn, user.tenant_id, "ai_dashboard_queries") == 0
        assert await consume_quota(conn, user.tenant_id, "comparisons") is False


async def test_mensaje_de_cola_send_read_archive(user_factory):
    user = await user_factory()
    marker = uuid.uuid4().hex
    async with system_tx() as conn:
        msg_id = await queues.send(conn, queues.AI_SCORING, {"tenant_id": user.tenant_id, "marker": marker})
    async with system_tx() as conn:
        batch = await queues.read(conn, queues.AI_SCORING, visibility_seconds=30, batch_size=100)
    mine = [message for message in batch if message.msg_id == msg_id]
    assert len(mine) == 1 and mine[0].message["marker"] == marker and mine[0].read_ct == 1

    async with system_tx() as conn:
        assert await queues.archive(conn, queues.AI_SCORING, msg_id) is True
        again = await queues.read(conn, queues.AI_SCORING, visibility_seconds=1, batch_size=100)
    assert all(message.msg_id != msg_id for message in again)


async def test_cola_desconocida():
    with pytest.raises(ValueError):
        await queues.send(None, "otra_cola", {})
