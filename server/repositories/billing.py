"""Suscripciones y eventos de webhook (Lemon_Squeezy, Tabla_Subscriptions).

Todo va con `system_tx`: `platform.billing_webhook_events` es de la plataforma y `subscriptions` solo lo
escribe el backend. La idempotencia sale del único sobre `payload_sha256`.
"""
from datetime import datetime
from typing import Any

from psycopg import AsyncConnection
from psycopg.types.json import Jsonb

LIVE_STATUSES = ("on_trial", "active", "past_due", "paused")

_INSERT_EVENT_SQL = """
insert into platform.billing_webhook_events (event_name, payload, payload_sha256, signature_valid, tenant_id)
values (%(event_name)s, %(payload)s, %(payload_sha256)s, %(signature_valid)s, %(tenant_id)s::uuid)
on conflict (payload_sha256) do nothing
returning id
"""

# El único parcial exige una sola suscripción vigente por tenant: la anterior se marca expirada
_EXPIRE_OTHERS_SQL = """
update public.subscriptions
set status = 'expired'
where tenant_id = %(tenant_id)s::uuid
  and status::text = any(%(live)s::text[])
  and coalesce(provider_subscription_id, '') <> coalesce(%(provider_subscription_id)s, '')
"""

_UPSERT_SUBSCRIPTION_SQL = """
insert into public.subscriptions (
  tenant_id, plan_id, provider, provider_customer_id, provider_subscription_id, status,
  current_period_end, cancel_at
) values (
  %(tenant_id)s::uuid, %(plan_id)s, 'lemonsqueezy', %(provider_customer_id)s, %(provider_subscription_id)s,
  %(status)s::public.subscription_status, %(current_period_end)s, %(cancel_at)s
)
on conflict (provider_subscription_id) do update set
  plan_id = excluded.plan_id,
  status = excluded.status,
  provider_customer_id = coalesce(excluded.provider_customer_id, public.subscriptions.provider_customer_id),
  current_period_end = coalesce(excluded.current_period_end, public.subscriptions.current_period_end),
  cancel_at = excluded.cancel_at
returning id::text as id, status::text as status, plan_id
"""

_LIVE_SUBSCRIPTION_SQL = """
select id::text as id, plan_id, status::text as status, provider_customer_id, provider_subscription_id
from public.subscriptions
where tenant_id = %(tenant_id)s::uuid
order by (status::text = any(%(live)s::text[])) desc, updated_at desc
limit 1
"""


async def record_event(
    conn: AsyncConnection,
    *,
    event_name: str,
    payload: dict[str, Any],
    payload_sha256: str,
    signature_valid: bool,
    tenant_id: str | None,
) -> int | None:
    """`None` = ya se había recibido este payload: el webhook es idempotente."""
    row = await (await conn.execute(_INSERT_EVENT_SQL, {
        "event_name": event_name, "payload": Jsonb(payload), "payload_sha256": payload_sha256,
        "signature_valid": signature_valid, "tenant_id": tenant_id,
    })).fetchone()
    return row["id"] if row else None


async def mark_processed(conn: AsyncConnection, event_id: int) -> None:
    await conn.execute(
        "update platform.billing_webhook_events set processed_at = now(), error = null where id = %s", (event_id,)
    )


async def mark_error(conn: AsyncConnection, event_id: int, error: str) -> None:
    await conn.execute(
        "update platform.billing_webhook_events set processed_at = now(), error = %s where id = %s",
        (error[:500], event_id),
    )


async def upsert_subscription(
    conn: AsyncConnection,
    *,
    tenant_id: str,
    plan_id: str,
    status: str,
    provider_subscription_id: str | None,
    provider_customer_id: str | None = None,
    current_period_end: datetime | None = None,
    cancel_at: datetime | None = None,
) -> dict[str, Any]:
    if status in LIVE_STATUSES:
        await conn.execute(_EXPIRE_OTHERS_SQL, {
            "tenant_id": tenant_id, "live": list(LIVE_STATUSES),
            "provider_subscription_id": provider_subscription_id,
        })
    return await (await conn.execute(_UPSERT_SUBSCRIPTION_SQL, {
        "tenant_id": tenant_id, "plan_id": plan_id, "status": status,
        "provider_subscription_id": provider_subscription_id, "provider_customer_id": provider_customer_id,
        "current_period_end": current_period_end, "cancel_at": cancel_at,
    })).fetchone()


async def latest_subscription(conn: AsyncConnection, tenant_id: str) -> dict[str, Any] | None:
    """La vigente si hay; si no, la última, para recuperar el `provider_customer_id` del portal."""
    return await (await conn.execute(
        _LIVE_SUBSCRIPTION_SQL, {"tenant_id": tenant_id, "live": list(LIVE_STATUSES)}
    )).fetchone()
