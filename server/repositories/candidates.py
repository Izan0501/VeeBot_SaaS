"""Candidatos, documentos y chunks (Vista_Candidate_List, Pipeline_Vectorial).

Lecturas y borrados van con `user_tx`, para que decida la RLS. La ingesta va con `system_tx(auth)`
después de validar el rol: `candidate_documents` y `candidate_document_chunks` no tienen políticas de
escritura ([[Integridad_Service_Role]]), y así el CV entero entra en una sola transacción.
"""
from typing import Any

from psycopg import AsyncConnection

from domain.chunking import Chunk
from integrations.pinecone_store import vector_id

_LIST_SQL = """
select * from public.v_candidate_list
where tenant_id = %s
order by score desc nulls last, created_at desc
"""

_DETAIL_SQL = """
select v.*, d.extracted_text
from public.v_candidate_list v
left join lateral (
  select doc.extracted_text
  from public.candidate_documents doc
  where doc.tenant_id = v.tenant_id and doc.candidate_id = v.id
  order by doc.created_at desc
  limit 1
) d on true
where v.tenant_id = %(tenant_id)s and v.id = %(candidate_id)s
"""

_BY_SHA256_SQL = """
select c.id::text as id, c.full_name
from public.candidate_documents d
join public.candidates c on c.tenant_id = d.tenant_id and c.id = d.candidate_id
where d.tenant_id = %s and d.sha256 = %s
"""

_INSERT_CANDIDATE_SQL = """
insert into public.candidates (id, tenant_id, full_name, email, phone, source, uploaded_by)
values (%(id)s::uuid, %(tenant_id)s::uuid, %(full_name)s, %(email)s, %(phone)s, %(source)s, (select auth.uid()))
returning id::text as id
"""

_INSERT_DOCUMENT_SQL = """
insert into public.candidate_documents (
  id, tenant_id, candidate_id, storage_path, original_filename, size_bytes, sha256,
  processing_status, extraction_method, extracted_text, text_char_count, uploaded_by
) values (
  %(id)s::uuid, %(tenant_id)s::uuid, %(candidate_id)s::uuid, %(storage_path)s, %(original_filename)s,
  %(size_bytes)s, %(sha256)s, %(processing_status)s::public.processing_status, %(extraction_method)s,
  %(extracted_text)s, %(text_char_count)s, (select auth.uid())
)
returning id::text as id
"""

_INSERT_CHUNK_SQL = """
insert into public.candidate_document_chunks (
  tenant_id, document_id, candidate_id, chunk_index, char_start, char_end, token_count,
  content_sha256, vector_index_id, pinecone_vector_id
) values (
  %(tenant_id)s::uuid, %(document_id)s::uuid, %(candidate_id)s::uuid, %(chunk_index)s, %(char_start)s,
  %(char_end)s, %(token_count)s, %(content_sha256)s, %(vector_index_id)s::uuid, %(pinecone_vector_id)s
)
returning id::text as id
"""


async def list_for_tenant(conn: AsyncConnection, tenant_id: str) -> list[dict[str, Any]]:
    return await (await conn.execute(_LIST_SQL, (tenant_id,))).fetchall()


async def detail(conn: AsyncConnection, tenant_id: str, candidate_id: str) -> dict[str, Any] | None:
    return await (await conn.execute(
        _DETAIL_SQL, {"tenant_id": tenant_id, "candidate_id": candidate_id}
    )).fetchone()


async def find_by_sha256(conn: AsyncConnection, tenant_id: str, sha256: str) -> dict[str, Any] | None:
    """El mismo archivo no se sube dos veces: U `(tenant_id, sha256)` en candidate_documents."""
    return await (await conn.execute(_BY_SHA256_SQL, (tenant_id, sha256))).fetchone()


async def delete_one(conn: AsyncConnection, tenant_id: str, candidate_id: str) -> bool:
    """La RLS decide (owner/admin o quien lo subió); los triggers encolan Pinecone y Storage."""
    cursor = await conn.execute(
        "delete from public.candidates where tenant_id = %s and id = %s", (tenant_id, candidate_id)
    )
    return cursor.rowcount > 0


async def delete_all(conn: AsyncConnection, tenant_id: str) -> int:
    cursor = await conn.execute("delete from public.candidates where tenant_id = %s", (tenant_id,))
    return cursor.rowcount


async def insert_candidate(
    conn: AsyncConnection,
    *,
    candidate_id: str,
    tenant_id: str,
    full_name: str,
    email: str | None = None,
    phone: str | None = None,
    source: str = "upload",
) -> str:
    row = await (await conn.execute(_INSERT_CANDIDATE_SQL, {
        "id": candidate_id, "tenant_id": tenant_id, "full_name": full_name,
        "email": email, "phone": phone, "source": source,
    })).fetchone()
    return row["id"]


async def insert_document(
    conn: AsyncConnection,
    *,
    document_id: str,
    tenant_id: str,
    candidate_id: str,
    storage_path: str,
    original_filename: str,
    size_bytes: int,
    sha256: str,
    processing_status: str,
    extracted_text: str | None,
    extraction_method: str | None,
) -> str:
    row = await (await conn.execute(_INSERT_DOCUMENT_SQL, {
        "id": document_id, "tenant_id": tenant_id, "candidate_id": candidate_id, "storage_path": storage_path,
        "original_filename": original_filename[:255], "size_bytes": size_bytes, "sha256": sha256,
        "processing_status": processing_status, "extraction_method": extraction_method,
        "extracted_text": extracted_text, "text_char_count": len(extracted_text or ""),
    })).fetchone()
    return row["id"]


async def insert_chunks(
    conn: AsyncConnection,
    *,
    tenant_id: str,
    candidate_id: str,
    document_id: str,
    vector_index_id: str,
    chunks: list[Chunk],
) -> list[str]:
    """Quedan en `pending`; el worker de `vector_sync` los embebe y los marca `synced`."""
    ids: list[str] = []
    for chunk in chunks:
        row = await (await conn.execute(_INSERT_CHUNK_SQL, {
            "tenant_id": tenant_id, "document_id": document_id, "candidate_id": candidate_id,
            "chunk_index": chunk.index, "char_start": chunk.char_start, "char_end": chunk.char_end,
            "token_count": chunk.token_count, "content_sha256": chunk.content_sha256,
            "vector_index_id": vector_index_id,
            "pinecone_vector_id": vector_id(candidate_id, document_id, chunk.index),
        })).fetchone()
        ids.append(row["id"])
    return ids


async def active_vector_index(conn: AsyncConnection) -> str:
    """`platform` no se expone por la API: solo se lee con `system_tx` ([[Tabla_Vector_Indexes]])."""
    row = await (await conn.execute(
        "select id::text as id from platform.vector_indexes where status = 'active' and provider = 'pinecone'"
    )).fetchone()
    if row is None:
        raise RuntimeError("no hay un índice vectorial activo en platform.vector_indexes")
    return row["id"]
