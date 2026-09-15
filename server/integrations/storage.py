"""Cliente mínimo de Supabase Storage con la secret key (ADR-13, Storage_Buckets_y_Politicas).

En `cvs` solo escribe el backend: no hay políticas de INSERT/UPDATE/DELETE para `authenticated`.
"""
from typing import Any
from urllib.parse import quote

import httpx

from core.errors import ServiceError


class StorageError(ServiceError):
    """Error de Storage con un `detail` seguro para el cliente."""


def _quote_path(path: str) -> str:
    return quote(path.lstrip("/"), safe="/")


def _error_from_response(response: httpx.Response) -> StorageError:
    try:
        body = response.json()
    except ValueError:
        body = {}
    body = body if isinstance(body, dict) else {}
    inner_status = str(body.get("statusCode") or response.status_code)
    error = body.get("error")
    if inner_status == "409":
        return StorageError("El archivo ya existe.", 409, code="duplicate")
    if inner_status == "404":
        return StorageError("El archivo no existe.", 404, code="not_found")
    if inner_status in {"401", "403"}:
        return StorageError("Sin permisos sobre el archivo.", 403, code="forbidden")
    if inner_status == "413":
        return StorageError("El archivo supera el tamaño permitido.", 413, code="too_large")
    if inner_status == "415" or error == "invalid_mime_type":
        return StorageError("Tipo de archivo no permitido.", 415, code="invalid_mime_type")
    return StorageError("El almacenamiento de archivos devolvió un error.", 502, code=error)


class StorageClient:
    def __init__(self, http: httpx.AsyncClient, storage_url: str, secret_key: str) -> None:
        self._http = http
        self._base_url = storage_url.rstrip("/")
        self._headers = {"apikey": secret_key}

    async def upload(self, bucket: str, path: str, content: bytes, content_type: str, *, upsert: bool = False) -> None:
        await self._request(
            "POST", f"/object/{bucket}/{_quote_path(path)}", content=content,
            headers={**self._headers, "Content-Type": content_type, "x-upsert": "true" if upsert else "false"},
        )

    async def remove(self, bucket: str, paths: list[str]) -> None:
        if paths:
            await self._request("DELETE", f"/object/{bucket}", json={"prefixes": paths}, headers=self._headers)

    async def create_signed_url(self, bucket: str, path: str, expires_in: int = 300) -> str:
        data = await self._request(
            "POST", f"/object/sign/{bucket}/{_quote_path(path)}", json={"expiresIn": expires_in}, headers=self._headers,
        )
        return f"{self._base_url}{data['signedURL']}"

    def public_url(self, bucket: str, path: str) -> str:
        return f"{self._base_url}/object/public/{bucket}/{_quote_path(path)}"

    async def _request(self, method: str, path: str, **kwargs: Any) -> dict[str, Any]:
        try:
            response = await self._http.request(method, f"{self._base_url}{path}", **kwargs)
        except httpx.HTTPError as exc:
            raise StorageError("El almacenamiento de archivos no está disponible.", 503, code="unavailable") from exc
        if response.status_code >= 400:
            raise _error_from_response(response)
        return response.json() if response.content else {}
