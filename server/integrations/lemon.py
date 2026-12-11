"""Cliente de Lemon Squeezy: checkout, portal y verificación de firma (Lemon_Squeezy).

La API key es secreta y viaja como `Bearer` (es una API propia de Lemon, no de Supabase). La firma del
webhook se compara con `compare_digest` sobre el body **crudo**.
"""
import hashlib
import hmac
import logging
from typing import Any

import httpx

from core.errors import ServiceError

logger = logging.getLogger("veebot.lemon")

API_HEADERS = {"Accept": "application/vnd.api+json", "Content-Type": "application/vnd.api+json"}
FALLBACK_PORTAL_URL = "https://app.lemonsqueezy.com/my-orders"
LIVE_STATUSES = frozenset({"on_trial", "active", "past_due", "paused"})


class LemonError(ServiceError):
    """Falla de la pasarela con un `detail` seguro para el cliente."""


def verify_signature(secret: str | None, raw_body: bytes, signature: str | None) -> bool:
    if not secret or not signature:
        return False
    digest = hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(digest, signature.strip())


def payload_sha256(raw_body: bytes) -> str:
    return hashlib.sha256(raw_body).hexdigest()


class LemonClient:
    def __init__(
        self,
        http: httpx.AsyncClient,
        *,
        api_url: str,
        api_key: str | None,
        store_id: str | None,
        variant_id: str | None,
    ) -> None:
        self._http = http
        self._api_url = api_url.rstrip("/")
        self._api_key = api_key
        self._store_id = store_id
        self._variant_id = variant_id

    @property
    def configured(self) -> bool:
        return bool(self._api_key and self._store_id and self._variant_id)

    @property
    def variant_id(self) -> str | None:
        return self._variant_id

    async def create_checkout(self, *, tenant_id: str, user_id: str, email: str | None) -> str:
        """`custom` viaja con `tenant_id`: el webhook nunca identifica por email (H11)."""
        if not self.configured:
            raise LemonError("Configuración de pagos incompleta", 500, code="not_configured")
        payload = {
            "data": {
                "type": "checkouts",
                "attributes": {
                    "checkout_data": {
                        "email": email,
                        "custom": {"tenant_id": tenant_id, "user_id": user_id},
                    }
                },
                "relationships": {
                    "store": {"data": {"type": "stores", "id": str(self._store_id)}},
                    "variant": {"data": {"type": "variants", "id": str(self._variant_id)}},
                },
            }
        }
        data = await self._request("POST", "/checkouts", json=payload)
        url = (((data.get("data") or {}).get("attributes") or {}).get("url"))
        if not url:
            raise LemonError("La pasarela no devolvió una URL de pago.", 502, code="no_url")
        return url

    async def customer_portal_url(self, customer_id: str | None) -> str:
        """Sin cliente en la pasarela (o si falla), se devuelve el portal genérico."""
        if not customer_id or not self._api_key:
            return FALLBACK_PORTAL_URL
        try:
            data = await self._request("GET", f"/customers/{customer_id}")
        except LemonError:
            return FALLBACK_PORTAL_URL
        urls = ((data.get("data") or {}).get("attributes") or {}).get("urls") or {}
        return urls.get("customer_portal") or FALLBACK_PORTAL_URL

    async def _request(self, method: str, path: str, *, json: dict[str, Any] | None = None) -> dict[str, Any]:
        headers = {**API_HEADERS, "Authorization": f"Bearer {self._api_key}"}
        try:
            response = await self._http.request(f"{method}", f"{self._api_url}{path}", headers=headers, json=json)
        except httpx.HTTPError as exc:
            raise LemonError("La pasarela de pago no está disponible.", 503, code="unavailable") from exc
        if response.status_code >= 400:
            logger.warning("Lemon Squeezy devolvió %s en %s", response.status_code, path)
            raise LemonError("Error al conectar con la pasarela de pago", 502, code=str(response.status_code))
        return response.json() if response.content else {}
