"""Perfil, tenant activo, branding y settings (Contrato_API_Compat).

Salvo lo marcado, todo se ejecuta con `user_tx`: la RLS decide qué ve y qué puede escribir el usuario,
y los GRANT por columna evitan que se toque nada más ([[RLS_Base_y_Grants]]).
"""
from typing import Any

from psycopg import AsyncConnection, sql

BRANDING_COLUMNS = frozenset({"logo_path", "primary_color", "accent_color", "secondary_color", "theme_mode"})
LIVE_SUBSCRIPTION_STATES = ("on_trial", "active", "past_due", "paused")

_ACCOUNT_SQL = """
select coalesce(p.full_name, '') as full_name,
       t.id::text as tenant_id, t.name as company_name, t.subdomain::text as subdomain, t.kind::text as kind,
       b.logo_path, b.primary_color, b.accent_color, b.secondary_color, b.theme_mode,
       s.ai_niche, s.min_score_threshold, s.medium_band_width, s.auto_reject_enabled, s.data_retention_days
from public.tenants t
join public.tenant_branding b on b.tenant_id = t.id
join public.tenant_settings s on s.tenant_id = t.id
left join public.profiles p on p.id = (select auth.uid())
where t.id = %(tenant_id)s
"""

_SETTINGS_SQL = """
select min_score_threshold, medium_band_width, auto_reject_enabled, ai_niche
from public.tenant_settings where tenant_id = %s
"""

_SOLE_OWNER_TENANTS_SQL = """
select t.id::text as tenant_id,
       exists (
         select 1 from public.subscriptions s
         where s.tenant_id = t.id and s.status::text = any(%(live)s::text[])
       ) as has_live_subscription
from public.tenant_memberships m
join public.tenants t on t.id = m.tenant_id
where m.user_id = %(user_id)s::uuid
  and m.role = 'owner'
  and m.status = 'active'
  and not exists (
    select 1 from public.tenant_memberships otro
    where otro.tenant_id = t.id
      and otro.user_id <> %(user_id)s::uuid
      and otro.role = 'owner'
      and otro.status = 'active'
  )
"""


async def account_overview(conn: AsyncConnection, tenant_id: str) -> dict[str, Any] | None:
    """Perfil + tenant + branding + settings en una consulta: es lo que arma `GET /auth/me`."""
    return await (await conn.execute(_ACCOUNT_SQL, {"tenant_id": tenant_id})).fetchone()


async def tenant_summary(conn: AsyncConnection, tenant_id: str) -> dict[str, Any] | None:
    """Lo mínimo para responder el login: el `subdomain` solo sirve si el tenant es organización."""
    return await (await conn.execute(
        "select id::text as tenant_id, name, subdomain::text as subdomain, kind::text as kind "
        "from public.tenants where id = %s",
        (tenant_id,),
    )).fetchone()


async def settings(conn: AsyncConnection, tenant_id: str) -> dict[str, Any] | None:
    return await (await conn.execute(_SETTINGS_SQL, (tenant_id,))).fetchone()


async def entitlements(conn: AsyncConnection, plan_id: str) -> dict[str, int | None]:
    """`limit_value` null = ilimitado; 0 = feature deshabilitada ([[Cuota_Atomica]])."""
    rows = await (await conn.execute(
        "select metric::text as metric, limit_value from public.plan_entitlements where plan_id = %s", (plan_id,)
    )).fetchall()
    return {row["metric"]: row["limit_value"] for row in rows}


async def update_profile_name(conn: AsyncConnection, full_name: str) -> None:
    await conn.execute("update public.profiles set full_name = %s where id = (select auth.uid())", (full_name,))


async def update_settings(
    conn: AsyncConnection, tenant_id: str, *, min_score_threshold: int, auto_reject_enabled: bool
) -> int:
    """0 filas = el rol no es owner/admin (la RLS no deja ver la fila para escribir)."""
    cursor = await conn.execute(
        "update public.tenant_settings set min_score_threshold = %s, auto_reject_enabled = %s where tenant_id = %s",
        (min_score_threshold, auto_reject_enabled, tenant_id),
    )
    return cursor.rowcount


async def update_branding(conn: AsyncConnection, tenant_id: str, values: dict[str, Any]) -> int:
    desconocidas = set(values) - BRANDING_COLUMNS
    if desconocidas:
        raise ValueError(f"columnas de branding no permitidas: {sorted(desconocidas)}")
    if not values:
        return 0
    asignaciones = sql.SQL(", ").join(
        sql.SQL("{} = {}").format(sql.Identifier(columna), sql.Placeholder(columna)) for columna in values
    )
    query = sql.SQL("update public.tenant_branding set {} where tenant_id = {}").format(
        asignaciones, sql.Placeholder("tenant_id")
    )
    cursor = await conn.execute(query, {**values, "tenant_id": tenant_id})
    return cursor.rowcount


async def branding_by_subdomain(conn: AsyncConnection, subdomain: str) -> dict[str, Any] | None:
    """RPC pública: no expone `ai_niche` ni la suscripción ([[Auth_Hook_y_RPCs]])."""
    return await (await conn.execute("select * from public.get_tenant_branding(%s)", (subdomain,))).fetchone()


async def create_organization(
    conn: AsyncConnection,
    *,
    name: str,
    subdomain: str,
    ai_niche: str | None,
    primary_color: str | None,
    accent_color: str | None,
    secondary_color: str | None,
) -> str:
    row = await (await conn.execute(
        "select public.create_organization_tenant(%s, %s, %s, %s, %s, %s)::text as tenant_id",
        (name, subdomain, ai_niche, primary_color, accent_color, secondary_color),
    )).fetchone()
    return row["tenant_id"]


# ── Solo con `system_tx`, para borrar la cuenta ──────────────────────────────


async def sole_owner_tenants(conn: AsyncConnection, user_id: str) -> list[dict[str, Any]]:
    """Tenants donde el usuario es el único owner activo: son los que se borran con la cuenta."""
    return await (await conn.execute(
        _SOLE_OWNER_TENANTS_SQL, {"user_id": user_id, "live": list(LIVE_SUBSCRIPTION_STATES)}
    )).fetchall()


async def purge_tenants(conn: AsyncConnection, tenant_ids: list[str]) -> int:
    """Borra los tenants en el mismo orden que `private.purge_pending_tenants()` ([[Cron_y_Retencion]]).

    Las suscripciones van primero porque su FK es **ON DELETE RESTRICT**: un tenant que alguna vez tuvo
    suscripción no se puede borrar de una. El comprobante contable queda en
    `platform.billing_webhook_events`, cuyo `tenant_id` es SET NULL.

    Y el tenant tiene que desaparecer **antes** que el usuario: al borrar `auth.users` la membresía cae
    por CASCADE, y `private.guard_last_owner` rechaza que se vaya el último owner de un tenant que sigue
    existiendo.
    """
    if not tenant_ids:
        return 0
    await conn.execute("delete from public.subscriptions where tenant_id = any(%s::uuid[])", (tenant_ids,))
    cursor = await conn.execute("delete from public.tenants where id = any(%s::uuid[])", (tenant_ids,))
    return cursor.rowcount
