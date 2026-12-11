"""Checkout, portal y webhook de Lemon Squeezy: firma, idempotencia y degradación de plan (H11)."""
import json

import pytest

from core.db import system_tx
from tests.helpers import LEMON_VARIANT_ID, bearer, lemon_signature

pytestmark = pytest.mark.asyncio(loop_scope="session")


def _payload(evento: str, *, tenant_id: str | None, variant_id: str = LEMON_VARIANT_ID, estado: str = "active",
             subscription_id: str = "sub-1", customer_id: str = "cust-1", renews_at: str | None = None) -> bytes:
    cuerpo = {
        "meta": {"event_name": evento, "custom_data": {"tenant_id": tenant_id} if tenant_id else {}},
        "data": {
            "id": subscription_id,
            "attributes": {
                "status": estado, "variant_id": variant_id, "customer_id": customer_id,
                "renews_at": renews_at or "2027-01-15T10:00:00.000000Z", "ends_at": None,
            },
        },
    }
    return json.dumps(cuerpo).encode()


async def _enviar(api_client, cuerpo: bytes, *, firma: str | None = None):
    cabeceras = {"Content-Type": "application/json"}
    if firma is not False:
        cabeceras["X-Signature"] = firma or lemon_signature(cuerpo)
    return await api_client.post("/payments/webhook", content=cuerpo, headers=cabeceras)


async def _suscripciones(tenant_id: str) -> list[dict]:
    async with system_tx() as conn:
        return await (await conn.execute(
            "select plan_id, status::text as estado, provider_subscription_id, provider_customer_id, "
            "current_period_end from public.subscriptions where tenant_id = %s::uuid order by updated_at",
            (tenant_id,),
        )).fetchall()


async def _eventos(sha_like: str | None = None) -> list[dict]:
    async with system_tx() as conn:
        return await (await conn.execute(
            "select event_name, signature_valid, processed_at is not null as procesado, error, "
            "tenant_id::text as tenant_id from platform.billing_webhook_events order by received_at"
        )).fetchall()


async def _limpiar_eventos() -> None:
    async with system_tx() as conn:
        await conn.execute("delete from platform.billing_webhook_events")


async def test_checkout_y_portal_solo_para_admins(api_client, user_factory, fake_lemon):
    owner, viewer = await user_factory(), await user_factory()
    fake_lemon.reset()
    async with system_tx() as conn:
        await conn.execute(
            "insert into public.tenant_memberships (tenant_id, user_id, role, status, joined_at) "
            "values (%s::uuid, %s::uuid, 'viewer', 'active', now())",
            (owner.tenant_id, viewer.id),
        )

    checkout = await api_client.post("/payments/create-checkout", headers=bearer(owner))
    assert checkout.status_code == 200 and checkout.json() == {"checkout_url": fake_lemon.checkout_url}
    assert fake_lemon.checkouts[0]["tenant_id"] == owner.tenant_id, "el tenant viaja en custom_data (H11)"
    assert fake_lemon.checkouts[0]["user_id"] == owner.id

    ajeno = await api_client.post(
        "/payments/create-checkout", headers={**bearer(viewer), "X-Tenant-Id": owner.tenant_id}
    )
    assert ajeno.status_code == 403

    sin_suscripcion = await api_client.post("/payments/create-portal", headers=bearer(owner))
    assert sin_suscripcion.json() == {"portal_url": fake_lemon.fallback_portal_url}

    async with system_tx() as conn:
        await conn.execute(
            "insert into public.subscriptions (tenant_id, plan_id, provider, status, provider_customer_id) "
            "values (%s::uuid, 'agency', 'lemonsqueezy', 'active', 'cust-9')",
            (owner.tenant_id,),
        )
    con_suscripcion = await api_client.post("/payments/create-portal", headers=bearer(owner))
    assert con_suscripcion.json() == {"portal_url": fake_lemon.portal_url}
    assert fake_lemon.portals[-1] == "cust-9"


async def test_webhook_rechaza_firma_invalida_pero_la_registra(api_client, user_factory):
    user = await user_factory()
    await _limpiar_eventos()
    cuerpo = _payload("subscription_created", tenant_id=user.tenant_id)

    respuesta = await _enviar(api_client, cuerpo, firma="0" * 64)
    assert respuesta.status_code == 401 and respuesta.json()["detail"] == "Firma inválida"

    sin_firma = await _enviar(api_client, cuerpo, firma=False)
    assert sin_firma.status_code == 401

    eventos = await _eventos()
    assert len(eventos) == 1, "el segundo intento tiene el mismo sha256: no se duplica"
    assert eventos[0]["signature_valid"] is False and eventos[0]["tenant_id"] is None
    assert await _suscripciones(user.tenant_id) == []
    await _limpiar_eventos()


async def test_webhook_activa_idempotente_y_degrada(api_client, user_factory):
    user = await user_factory()
    await _limpiar_eventos()

    creada = await _enviar(api_client, _payload("subscription_created", tenant_id=user.tenant_id))
    assert creada.status_code == 200 and creada.json() == {"status": "processed"}
    [suscripcion] = await _suscripciones(user.tenant_id)
    assert (suscripcion["plan_id"], suscripcion["estado"]) == ("agency", "active")
    assert (suscripcion["provider_subscription_id"], suscripcion["provider_customer_id"]) == ("sub-1", "cust-1")
    assert suscripcion["current_period_end"] is not None

    perfil = (await api_client.get("/auth/me", headers=bearer(user))).json()
    assert (perfil["plan"], perfil["role"]) == ("agency", "Premium"), "el plan habilita las funciones (H17)"

    repetido = await _enviar(api_client, _payload("subscription_created", tenant_id=user.tenant_id))
    assert repetido.json() == {"status": "duplicate"}
    assert len(await _eventos()) == 1

    vencida = await _enviar(api_client, _payload(
        "subscription_expired", tenant_id=user.tenant_id, estado="expired", renews_at="2026-02-01T10:00:00.000000Z"
    ))
    assert vencida.json() == {"status": "processed"}
    [suscripcion] = await _suscripciones(user.tenant_id)
    assert suscripcion["estado"] == "expired"
    degradado = (await api_client.get("/auth/me", headers=bearer(user))).json()
    assert (degradado["plan"], degradado["role"]) == ("starter", "Free"), "al expirar vuelve a starter"
    await _limpiar_eventos()


async def test_webhook_falla_cerrado_sin_tenant_ni_variante(api_client, user_factory):
    user = await user_factory()
    await _limpiar_eventos()

    sin_tenant = await _enviar(api_client, _payload("subscription_created", tenant_id=None))
    assert sin_tenant.status_code == 200 and sin_tenant.json() == {"status": "ignored"}

    otra_variante = await _enviar(api_client, _payload(
        "subscription_created", tenant_id=user.tenant_id, variant_id="000000", subscription_id="sub-otro"
    ))
    assert otra_variante.json() == {"status": "ignored"}

    desconocido = await _enviar(api_client, _payload(
        "order_refunded", tenant_id=user.tenant_id, subscription_id="sub-x"
    ))
    assert desconocido.json() == {"status": "ignored"}

    assert await _suscripciones(user.tenant_id) == [], "ningún caso ambiguo cambia el plan"
    eventos = await _eventos()
    assert len(eventos) == 3 and all(evento["error"] for evento in eventos)
    assert all(evento["procesado"] for evento in eventos), "quedan cerrados: la pasarela no reintenta"
    await _limpiar_eventos()
