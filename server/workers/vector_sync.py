"""Worker de la cola `vector_sync` (Pipeline_Vectorial, Contrato_Pinecone).

Operaciones: `upsert`, `delete_prefix`, `delete_namespace` y `reconcile`. Todo es idempotente: los IDs de
Pinecone son deterministas y el `upsert` relee el estado de los chunks antes de trabajar.

Sin Pinecone configurado, los chunks quedan `failed` con `sync_error` y el mensaje se archiva: en
desarrollo no tiene sentido reintentar para siempre.
"""
import asyncio
import logging
from typing import Any

from core.db import system_tx
from integrations.pinecone_store import PineconeStore, VectorRecord
from repositories import chunks as chunks_repo, queues

logger = logging.getLogger("veebot.workers.vector_sync")

NOT_CONFIGURED = "pinecone no configurado"


class VectorSyncHandler:
    def __init__(self, store: PineconeStore | None, embedder: Any) -> None:
        self._store = store
        self._embedder = embedder

    async def __call__(self, message: dict[str, Any]) -> None:
        operacion = message.get("op")
        tenant_id = message.get("tenant_id")
        if not tenant_id:
            logger.error("Mensaje de vector_sync sin tenant_id: %s", operacion)
            return
        if operacion == "upsert":
            await self._upsert(tenant_id, [str(chunk) for chunk in message.get("chunk_ids") or []])
        elif operacion == "delete_prefix":
            await self._delete_prefix(tenant_id, message.get("prefix"))
        elif operacion == "delete_namespace":
            await self._delete_namespace(message.get("namespace") or tenant_id)
        elif operacion == "reconcile":
            await self._reconcile(tenant_id)
        else:
            logger.error("Operación desconocida en vector_sync: %s", operacion)

    async def _upsert(self, tenant_id: str, chunk_ids: list[str]) -> None:
        if not chunk_ids:
            return
        async with system_tx() as conn:
            filas = await chunks_repo.by_ids(conn, tenant_id, chunk_ids)
        pendientes = [fila for fila in filas if fila["sync_status"] != "synced" and (fila["content"] or "").strip()]
        if not pendientes:
            return
        if self._store is None or self._embedder is None:
            async with system_tx() as conn:
                await chunks_repo.mark_failed(conn, [fila["id"] for fila in pendientes], NOT_CONFIGURED)
            logger.warning("Sin Pinecone: %s chunks quedaron en failed", len(pendientes))
            return

        vectores = await self._embedder.embed_async([fila["content"] for fila in pendientes])
        registros = [
            VectorRecord(
                candidate_id=fila["candidate_id"], document_id=fila["document_id"],
                chunk_index=fila["chunk_index"], content_sha256=fila["content_sha256"], values=vector,
            )
            for fila, vector in zip(pendientes, vectores, strict=True)
        ]
        try:
            await asyncio.to_thread(self._store.upsert, tenant_id, registros)
        except Exception as exc:
            async with system_tx() as conn:
                await chunks_repo.mark_failed(conn, [fila["id"] for fila in pendientes], str(exc))
            raise
        async with system_tx() as conn:
            await chunks_repo.mark_synced(conn, [fila["id"] for fila in pendientes])

    async def _delete_prefix(self, tenant_id: str, prefix: str | None) -> None:
        if self._store is None or not prefix:
            return
        await asyncio.to_thread(self._store.delete_prefix, tenant_id, prefix)

    async def _delete_namespace(self, namespace: str) -> None:
        if self._store is None:
            return
        await asyncio.to_thread(self._store.delete_namespace, namespace)

    async def _reconcile(self, tenant_id: str) -> None:
        """Borra de Pinecone lo que no esté `synced` en Postgres y re-encola lo que falta ([[H06_Vectores_Huerfanos]])."""
        if self._store is None:
            return
        async with system_tx() as conn:
            esperados = await chunks_repo.synced_vector_ids(conn, tenant_id)
            faltantes = await chunks_repo.unsynced_ids(conn, tenant_id)
        en_pinecone = set(await asyncio.to_thread(lambda: list(self._store.list_ids(tenant_id))))
        sobrantes = en_pinecone - esperados
        if sobrantes:
            await asyncio.to_thread(self._store.delete_ids, tenant_id, sorted(sobrantes))
            logger.info("Reconcile %s: %s vectores huérfanos borrados", tenant_id, len(sobrantes))
        if faltantes:
            async with system_tx() as conn:
                await queues.send(
                    conn, queues.VECTOR_SYNC, {"op": "upsert", "tenant_id": tenant_id, "chunk_ids": faltantes}
                )
