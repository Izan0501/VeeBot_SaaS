"""Cuotas del plan con `private.consume_quota` (Cuota_Atomica). Solo con `system_tx`."""
from psycopg import AsyncConnection

_CURRENT_USAGE_SQL = """
select coalesce(uc.used, 0) as used
from (select private.tenant_plan_id(%(tenant_id)s::uuid) as plan_id) vigente
left join public.plan_entitlements e
  on e.plan_id = vigente.plan_id
 and e.metric = %(metric)s::public.quota_metric
left join public.usage_counters uc
  on uc.tenant_id = %(tenant_id)s::uuid
 and uc.metric = %(metric)s::public.quota_metric
 and uc.period_start = case e.reset_interval
                         when 'monthly' then date_trunc('month', now())::date
                         else date '1970-01-01'
                       end
"""


async def consume_quota(conn: AsyncConnection, tenant_id: str, metric: str, amount: int = 1) -> bool:
    """Suma `amount` si entra en el límite del plan; `False` si se agotó o la feature está deshabilitada."""
    row = await (await conn.execute(
        "select private.consume_quota(%s::uuid, %s::public.quota_metric, %s::integer) as ok",
        (tenant_id, metric, amount),
    )).fetchone()
    return bool(row["ok"])


async def current_usage(conn: AsyncConnection, tenant_id: str, metric: str) -> int:
    row = await (await conn.execute(_CURRENT_USAGE_SQL, {"tenant_id": tenant_id, "metric": metric})).fetchone()
    return int(row["used"])


async def current_plan(conn: AsyncConnection, tenant_id: str) -> str:
    row = await (await conn.execute("select private.tenant_plan_id(%s::uuid) as plan_id", (tenant_id,))).fetchone()
    return row["plan_id"]
