"""Checkout, webhook y portal de Lemon Squeezy (Lemon_Squeezy).

El webhook es la parte delicada: valida la firma sobre el body crudo, es idempotente por sha256,
identifica el tenant **solo** por `custom_data` y baja de plan cuando corresponde ([[H11_Webhook_Sin_Degradacion]]).
"""
import logging
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status

from api.deps import get_lemon
from core.auth import get_auth
from core.context import AuthContext, TenantContext
from core.db import system_tx
from core.settings import Settings, get_settings
from core.tenancy import require_admin
from integrations.lemon import payload_sha256, verify_signature
from repositories import billing
from repositories.emails import period_end

logger = logging.getLogger("veebot.payments")
router = APIRouter(tags=["Pagos"])

PAID_PLAN = "agency"
# Estado de la suscripción según el evento; None = se toma de `attributes.status`
EVENT_STATUS = {
    "subscription_created": None,
    "subscription_updated": None,
    "subscription_resumed": None,
    "subscription_unpaused": None,
    "subscription_payment_success": "active",
    "subscription_payment_failed": "past_due",
    "subscription_paused": "paused",
    "subscription_cancelled": "cancelled",
    "subscription_expired": "expired",
}
VALID_STATUSES = frozenset({"on_trial", "active", "paused", "past_due", "unpaid", "cancelled", "expired"})


@router.post("/payments/create-checkout")
async def create_checkout(
    tenant: TenantContext = Depends(require_admin),
    auth: AuthContext = Depends(get_auth),
    lemon: Any = Depends(get_lemon),
) -> dict[str, str]:
    url = await lemon.create_checkout(tenant_id=tenant.tenant_id, user_id=auth.user_id, email=auth.email)
    return {"checkout_url": url}


@router.post("/payments/create-portal")
async def create_portal(
    tenant: TenantContext = Depends(require_admin), lemon: Any = Depends(get_lemon)
) -> dict[str, str]:
    async with system_tx() as conn:
        suscripcion = await billing.latest_subscription(conn, tenant.tenant_id)
    customer_id = (suscripcion or {}).get("provider_customer_id")
    return {"portal_url": await lemon.customer_portal_url(customer_id)}


@router.post("/payments/webhook")
async def lemon_webhook(
    request: Request,
    x_signature: str | None = Header(default=None),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    raw_body = await request.body()
    secreto = settings.lemon_webhook_secret.get_secret_value() if settings.lemon_webhook_secret else None
    firma_valida = verify_signature(secreto, raw_body, x_signature)
    sha256 = payload_sha256(raw_body)

    try:
        payload = await request.json()
    except ValueError:
        payload = {}
    meta = payload.get("meta") or {}
    datos = payload.get("data") or {}
    atributos = datos.get("attributes") or {}
    evento = str(meta.get("event_name") or "unknown")
    tenant_id = ((meta.get("custom_data") or {}).get("tenant_id")) or None

    async with system_tx() as conn:
        event_id = await billing.record_event(
            conn, event_name=evento, payload=payload, payload_sha256=sha256,
            signature_valid=firma_valida, tenant_id=tenant_id if firma_valida else None,
        )
    if not firma_valida:
        # Queda registrado el intento, con la firma marcada como inválida
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Firma inválida")
    if event_id is None:
        return {"status": "duplicate"}

    error = await _procesar(evento, datos, atributos, tenant_id, settings)
    async with system_tx() as conn:
        if error:
            await billing.mark_error(conn, event_id, error)
        else:
            await billing.mark_processed(conn, event_id)
    if error:
        logger.warning("Webhook %s no aplicado: %s", evento, error)
        return {"status": "ignored"}
    return {"status": "processed"}


async def _procesar(
    evento: str, datos: dict[str, Any], atributos: dict[str, Any], tenant_id: str | None, settings: Settings
) -> str | None:
    """Devuelve el motivo por el que no se aplicó, o `None` si se aplicó."""
    if evento not in EVENT_STATUS:
        return f"evento no manejado: {evento}"
    if not tenant_id:
        # Nunca se resuelve por email: sin custom_data no se toca ninguna suscripción
        return "el payload no trae meta.custom_data.tenant_id"

    variante = atributos.get("variant_id")
    if str(variante) != str(settings.lemon_variant_id or ""):
        return f"variante {variante} no corresponde a LEMON_VARIANT_ID"

    estado = EVENT_STATUS[evento] or str(atributos.get("status") or "")
    if estado not in VALID_STATUSES:
        return f"estado desconocido: {estado}"

    async with system_tx() as conn:
        await billing.upsert_subscription(
            conn,
            tenant_id=tenant_id,
            plan_id=PAID_PLAN,
            status=estado,
            provider_subscription_id=str(datos.get("id")) if datos.get("id") else None,
            provider_customer_id=str(atributos["customer_id"]) if atributos.get("customer_id") else None,
            current_period_end=period_end(atributos.get("renews_at")),
            cancel_at=period_end(atributos.get("ends_at")),
        )
    return None
