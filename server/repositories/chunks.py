"""Chunks para el worker de vectores y para el RAG (Pipeline_Vectorial, ADR_08_Postgres_Fuente_de_Verdad).

El texto no se guarda dos veces: se reconstruye con `substr(extracted_text, char_start + 1, …)`. Postgres
es la fuente de verdad, así que todo lo que devuelve Pinecone se vuelve a leer de acá filtrando por tenant.
"""
from typing import Any

from psycopg import AsyncConnection

_TEXTO = "substr(d.extracted_text, c.char_start + 1, c.char_end - c.char_start)"

_BY_IDS_SQL = f"""
select c.id::text as id, c.candidate_id::text as candidate_id, c.document_id::text as document_id,
       c.chunk_index, c.content_sha256, c.sync_status::text as sync_status, {_TEXTO} as content
from public.candidate_document_chunks c
join public.candidate_documents d on d.tenant_id = c.tenant_id and d.id = c.document_id
where c.tenant_id = %s and c.id = any(%s::uuid[])
order by c.candidate_id, c.chunk_index
"""

_BY_VECTOR_IDS_SQL = f"""
select c.id::text as id, c.candidate_id::text as candidate_id, c.chunk_index, cand.full_name,
       {_TEXTO} as content
from public.candidate_document_chunks c
join public.candidate_documents d on d.tenant_id = c.tenant_id and d.id = c.document_id
join public.candidates cand on cand.tenant_id = c.tenant_id and cand.id = c.candidate_id
where c.tenant_id = %s and c.pinecone_vector_id = any(%s::text[])
"""

_DOCUMENT_TEXT_SQL = """
select d.extracted_text
from public.candidate_documents d
where d.tenant_id = %s and d.candidate_id = %s and d.extracted_text is not null
order by d.created_at desc
limit 1
"""

_SYNCED_VECTOR_IDS_SQL = """
select pinecone_vector_id from public.candidate_document_chunks
where tenant_id = %s and sync_status = 'synced'
"""

_UNSYNCED_IDS_SQL = """
select id::text as id from public.candidate_document_chunks
where tenant_id = %s and sync_status <> 'synced'
"""


async def by_ids(conn: AsyncConnection, tenant_id: str, chunk_ids: list[str]) -> list[dict[str, Any]]:
    if not chunk_ids:
        return []
    return await (await conn.execute(_BY_IDS_SQL, (tenant_id, chunk_ids))).fetchall()


async def by_vector_ids(conn: AsyncConnection, tenant_id: str, vector_ids: list[str]) -> list[dict[str, Any]]:
    """Doble verificación de tenant: un ID de Pinecone de otro tenant no devuelve filas."""
    if not vector_ids:
        return []
    return await (await conn.execute(_BY_VECTOR_IDS_SQL, (tenant_id, vector_ids))).fetchall()


async def document_text(conn: AsyncConnection, tenant_id: str, candidate_id: str) -> str | None:
    """Respaldo del RAG cuando no hay Pinecone: el CV completo del último documento."""
    row = await (await conn.execute(_DOCUMENT_TEXT_SQL, (tenant_id, candidate_id))).fetchone()
    return row["extracted_text"] if row else None


async def mark_synced(conn: AsyncConnection, chunk_ids: list[str]) -> int:
    if not chunk_ids:
        return 0
    cursor = await conn.execute(
        "update public.candidate_document_chunks "
        "set sync_status = 'synced', synced_at = now(), sync_error = null where id = any(%s::uuid[])",
        (chunk_ids,),
    )
    return cursor.rowcount


async def mark_failed(conn: AsyncConnection, chunk_ids: list[str], error: str) -> int:
    if not chunk_ids:
        return 0
    cursor = await conn.execute(
        "update public.candidate_document_chunks "
        "set sync_status = 'failed', sync_error = %s where id = any(%s::uuid[])",
        (error[:500], chunk_ids),
    )
    return cursor.rowcount


async def synced_vector_ids(conn: AsyncConnection, tenant_id: str) -> set[str]:
    filas = await (await conn.execute(_SYNCED_VECTOR_IDS_SQL, (tenant_id,))).fetchall()
    return {fila["pinecone_vector_id"] for fila in filas}


async def unsynced_ids(conn: AsyncConnection, tenant_id: str) -> list[str]:
    filas = await (await conn.execute(_UNSYNCED_IDS_SQL, (tenant_id,))).fetchall()
    return [fila["id"] for fila in filas]
