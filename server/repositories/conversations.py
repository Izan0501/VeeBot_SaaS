"""Conversaciones y mensajes de IA (Tabla_AI_Conversations, Tabla_AI_Messages).

Las conversaciones son **privadas de su dueño** ([[ADR_04_Visibilidad_Pool_Chats_Privados]]): con `user_tx`
solo se ven y se borran las propias. La escritura de mensajes es de backend, así que va con `system_tx`.
Se ordena por `id` y no por `created_at`: los dos mensajes de un turno comparten el instante.
"""
from typing import Any

from psycopg import AsyncConnection

DIGITAL_TWIN = "digital_twin"
DASHBOARD_ASSISTANT = "dashboard_assistant"

_FIND_TWIN_SQL = """
select id::text as id from public.ai_conversations
where tenant_id = %s and user_id = %s and kind = 'digital_twin' and candidate_id = %s
"""

_FIND_ASSISTANT_SQL = """
select id::text as id from public.ai_conversations
where tenant_id = %s and user_id = %s and kind = 'dashboard_assistant'
"""

# `on conflict do nothing` sobre los índices únicos parciales: dos pedidos a la vez no chocan
_INSERT_TWIN_SQL = """
insert into public.ai_conversations (tenant_id, user_id, kind, candidate_id, title)
values (%s::uuid, %s::uuid, 'digital_twin', %s::uuid, %s)
on conflict do nothing
returning id::text as id
"""

_INSERT_ASSISTANT_SQL = """
insert into public.ai_conversations (tenant_id, user_id, kind, title)
values (%s::uuid, %s::uuid, 'dashboard_assistant', %s)
on conflict do nothing
returning id::text as id
"""

_INSERT_MESSAGE_SQL = """
insert into public.ai_messages (tenant_id, conversation_id, role, content, ai_request_id, retrieved_chunk_ids)
values (%(tenant_id)s::uuid, %(conversation_id)s::uuid, %(role)s::public.message_role, %(content)s,
        %(ai_request_id)s::uuid, %(retrieved_chunk_ids)s::uuid[])
returning id
"""

_MESSAGES_SQL = """
select id, role::text as role, content
from public.ai_messages
where tenant_id = %s and conversation_id = %s
order by id
"""

_RECENT_MESSAGES_SQL = """
select id, role::text as role, content from (
  select id, role, content
  from public.ai_messages
  where tenant_id = %s and conversation_id = %s
  order by id desc
  limit %s
) ultimos
order by id
"""

MAX_CONTENT_CHARS = 32000  # CHECK de ai_messages


async def find_twin(conn: AsyncConnection, tenant_id: str, user_id: str, candidate_id: str) -> str | None:
    row = await (await conn.execute(_FIND_TWIN_SQL, (tenant_id, user_id, candidate_id))).fetchone()
    return row["id"] if row else None


async def find_assistant(conn: AsyncConnection, tenant_id: str, user_id: str) -> str | None:
    row = await (await conn.execute(_FIND_ASSISTANT_SQL, (tenant_id, user_id))).fetchone()
    return row["id"] if row else None


async def get_or_create_twin(
    conn: AsyncConnection, tenant_id: str, user_id: str, candidate_id: str, title: str | None = None
) -> str:
    existente = await find_twin(conn, tenant_id, user_id, candidate_id)
    if existente:
        return existente
    row = await (await conn.execute(
        _INSERT_TWIN_SQL, (tenant_id, user_id, candidate_id, (title or "")[:200] or None)
    )).fetchone()
    return row["id"] if row else await find_twin(conn, tenant_id, user_id, candidate_id)


async def get_or_create_assistant(
    conn: AsyncConnection, tenant_id: str, user_id: str, title: str | None = None
) -> str:
    existente = await find_assistant(conn, tenant_id, user_id)
    if existente:
        return existente
    row = await (await conn.execute(
        _INSERT_ASSISTANT_SQL, (tenant_id, user_id, (title or "")[:200] or None)
    )).fetchone()
    return row["id"] if row else await find_assistant(conn, tenant_id, user_id)


async def messages(conn: AsyncConnection, tenant_id: str, conversation_id: str) -> list[dict[str, Any]]:
    return await (await conn.execute(_MESSAGES_SQL, (tenant_id, conversation_id))).fetchall()


async def recent_messages(
    conn: AsyncConnection, tenant_id: str, conversation_id: str, limit: int = 6
) -> list[dict[str, Any]]:
    return await (await conn.execute(_RECENT_MESSAGES_SQL, (tenant_id, conversation_id, limit))).fetchall()


async def insert_message(
    conn: AsyncConnection,
    *,
    tenant_id: str,
    conversation_id: str,
    role: str,
    content: str,
    ai_request_id: str | None = None,
    retrieved_chunk_ids: list[str] | None = None,
) -> int:
    row = await (await conn.execute(_INSERT_MESSAGE_SQL, {
        "tenant_id": tenant_id, "conversation_id": conversation_id, "role": role,
        "content": content[:MAX_CONTENT_CHARS], "ai_request_id": ai_request_id,
        "retrieved_chunk_ids": retrieved_chunk_ids,
    })).fetchone()
    return row["id"]


async def delete_conversation(conn: AsyncConnection, tenant_id: str, conversation_id: str) -> int:
    """Con `user_tx`: la RLS solo deja borrar las propias. Los mensajes caen en cascada."""
    cursor = await conn.execute(
        "delete from public.ai_conversations where tenant_id = %s and id = %s", (tenant_id, conversation_id)
    )
    return cursor.rowcount


async def delete_twin(conn: AsyncConnection, tenant_id: str, candidate_id: str) -> int:
    cursor = await conn.execute(
        "delete from public.ai_conversations "
        "where tenant_id = %s and candidate_id = %s and kind = 'digital_twin' and user_id = (select auth.uid())",
        (tenant_id, candidate_id),
    )
    return cursor.rowcount


async def delete_assistant(conn: AsyncConnection, tenant_id: str) -> int:
    cursor = await conn.execute(
        "delete from public.ai_conversations "
        "where tenant_id = %s and kind = 'dashboard_assistant' and user_id = (select auth.uid())",
        (tenant_id,),
    )
    return cursor.rowcount
