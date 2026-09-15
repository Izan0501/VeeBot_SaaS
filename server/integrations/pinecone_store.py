"""Índice vectorial en Pinecone según Contrato_Pinecone.

namespace = tenant_id · id = cand#{candidate}#doc#{document}#chunk#{n} · metadata sin PII ni texto.
El cliente de Pinecone es síncrono: los workers lo llaman con asyncio.to_thread.
"""
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from typing import Any

from integrations.embeddings import MODEL_NAME

UPSERT_BATCH = 100
DELETE_BATCH = 1000


def vector_id(candidate_id: str, document_id: str, chunk_index: int) -> str:
    return f"cand#{candidate_id}#doc#{document_id}#chunk#{chunk_index}"


def candidate_prefix(candidate_id: str) -> str:
    return f"cand#{candidate_id}#"


@dataclass(frozen=True)
class VectorRecord:
    candidate_id: str
    document_id: str
    chunk_index: int
    content_sha256: str
    values: list[float]


@dataclass(frozen=True)
class VectorMatch:
    id: str
    score: float


def create_pinecone_index(api_key: str | None, index_name: str | None) -> Any:
    if not api_key or not index_name:
        return None
    from pinecone import Pinecone

    return Pinecone(api_key=api_key).Index(index_name)


class PineconeStore:
    def __init__(self, index: Any, *, embedding_model: str = MODEL_NAME) -> None:
        self._index = index
        self._embedding_model = embedding_model

    def upsert(self, tenant_id: str, records: list[VectorRecord]) -> int:
        vectors = [
            {
                "id": vector_id(record.candidate_id, record.document_id, record.chunk_index),
                "values": record.values,
                "metadata": {
                    "tenant_id": tenant_id,
                    "candidate_id": record.candidate_id,
                    "document_id": record.document_id,
                    "chunk_index": record.chunk_index,
                    "embedding_model": self._embedding_model,
                    "content_sha256": record.content_sha256,
                },
            }
            for record in records
        ]
        for start in range(0, len(vectors), UPSERT_BATCH):
            self._index.upsert(vectors=vectors[start:start + UPSERT_BATCH], namespace=tenant_id)
        return len(vectors)

    def query(
        self, tenant_id: str, values: list[float], *, top_k: int = 8, candidate_id: str | None = None
    ) -> list[VectorMatch]:
        response = self._index.query(
            namespace=tenant_id,
            vector=values,
            top_k=top_k,
            include_values=False,
            include_metadata=False,
            filter={"candidate_id": {"$eq": candidate_id}} if candidate_id else None,
        )
        return [
            VectorMatch(id=_field(match, "id"), score=float(_field(match, "score")))
            for match in _field(response, "matches")
        ]

    def list_ids(self, tenant_id: str, prefix: str = "cand#") -> Iterator[str]:
        for page in self._index.list(prefix=prefix, namespace=tenant_id):
            yield from page

    def delete_ids(self, tenant_id: str, ids: Iterable[str]) -> int:
        pending = list(ids)
        for start in range(0, len(pending), DELETE_BATCH):
            self._index.delete(ids=pending[start:start + DELETE_BATCH], namespace=tenant_id)
        return len(pending)

    def delete_prefix(self, tenant_id: str, prefix: str) -> int:
        # Se listan todos los IDs antes de borrar para no invalidar la paginación
        return self.delete_ids(tenant_id, list(self.list_ids(tenant_id, prefix)))

    def delete_namespace(self, tenant_id: str) -> None:
        try:
            self._index.delete(delete_all=True, namespace=tenant_id)
        except Exception as exc:
            if not _is_not_found(exc):
                raise


def _field(obj: Any, name: str) -> Any:
    return obj[name] if isinstance(obj, dict) else getattr(obj, name)


def _is_not_found(exc: Exception) -> bool:
    return getattr(exc, "status", None) == 404 or "not found" in str(exc).lower()
