---
tipo: flujo
dominio: billing
estado: verificado-local
migracion: 20260914120900_functions_triggers.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, cuotas, concurrencia, sql]
---

# 🔒 Cuota atómica

## `private.tenant_plan_id(p_tenant_id uuid) → text`
Devuelve el plan de la suscripción vigente (`on_trial`, `active`, `past_due` o `paused`); si no hay, `'starter'`.

## `private.consume_quota(p_tenant_id, p_metric, p_amount default 1) → boolean`
1. Busca el entitlement del plan del tenant para esa métrica. **Si no existe, devuelve `false`: falla cerrado** (🔁 R9).
2. Si `feature_enabled = false`, devuelve `false`.
3. Si `limit_value` no es null y `p_amount > limit_value`, devuelve `false`.
4. `period_start` es `date_trunc('month', now())` si el reset es mensual, o `1970-01-01` si es `never`.
5. En una sola sentencia:
```sql
insert into public.usage_counters as uc (tenant_id, metric, period_start, used)
values (p_tenant_id, p_metric, v_period, p_amount)
on conflict (tenant_id, metric, period_start)
do update set used = uc.used + excluded.used, updated_at = now()
where v_limit is null or uc.used + excluded.used <= v_limit
returning true;  -- si no devuelve fila, la cuota está agotada
```
El bloqueo de fila del `ON CONFLICT` hace que no haya carreras entre peticiones concurrentes ([[H10_Paywall_No_Atomico]]).

## Wrapper `public.consume_quota(...)`
`security definer`, con EXECUTE **solo para `service_role`**. Es para cuando el backend usa PostgREST; con `DATABASE_URL` se puede llamar directo a la función privada.

Ver [[Tabla_Usage_Counters]] · [[Tabla_Plan_Entitlements]] · [[Planes_y_Limites]]
