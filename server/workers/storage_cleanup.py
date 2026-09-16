"""Worker de la cola `storage_cleanup`: borra el archivo cuando se borra su documento.

El trigger de [[Tabla_Candidate_Documents]] encola `{tenant_id, bucket, path}` al borrar la fila, así que
Postgres sigue siendo la fuente de verdad y Storage se alinea después.
"""
import logging
from typing import Any

from integrations.storage import StorageError

logger = logging.getLogger("veebot.workers.storage_cleanup")


class StorageCleanupHandler:
    def __init__(self, storage: Any) -> None:
        self._storage = storage

    async def __call__(self, message: dict[str, Any]) -> None:
        bucket, path = message.get("bucket"), message.get("path")
        if not (bucket and path):
            logger.error("Mensaje de storage_cleanup incompleto")
            return
        try:
            await self._storage.remove(bucket, [path])
        except StorageError as exc:
            if exc.code == "not_found":
                return  # ya no está: el borrado es idempotente
            raise
