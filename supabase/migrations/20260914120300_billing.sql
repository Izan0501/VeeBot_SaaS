-- =============================================================================
-- 20260914120300_billing.sql
-- Planes, entitlements, suscripciones, webhooks y contadores de uso.
-- Notas: memory/05-Modelo-Datos/Billing/*.md · memory/01-Proyecto/Planes_y_Limites.md
-- =============================================================================

-- ── public.plans ─────────────────────────────────────────────────────────────
create table public.plans (
  id                  text primary key,
  name                text not null,
  price_cents         integer not null,
  currency            text not null default 'USD',
  billing_interval    text not null default 'month',
  lemon_variant_id    text,
  data_retention_days integer,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  constraint plans_id_format check (id ~ '^[a-z][a-z0-9_]{1,30}$'),
  constraint plans_price_non_negative check (price_cents >= 0),
  constraint plans_currency_format check (currency ~ '^[A-Z]{3}$'),
  constraint plans_interval check (billing_interval in ('month', 'year')),
  constraint plans_retention_positive check (data_retention_days is null or data_retention_days > 0),
  constraint plans_lemon_variant_id_key unique (lemon_variant_id)
);
comment on table public.plans is 'Catálogo de planes (precios públicos). Nota: Tabla_Plans.';

-- ── public.plan_entitlements ─────────────────────────────────────────────────
create table public.plan_entitlements (
  plan_id         text not null references public.plans (id) on delete cascade,
  metric          public.quota_metric not null,
  limit_value     integer,
  reset_interval  public.reset_interval not null default 'never',
  feature_enabled boolean not null default true,
  primary key (plan_id, metric),
  constraint plan_entitlements_limit_non_negative check (limit_value is null or limit_value >= 0)
);
comment on table public.plan_entitlements is 'Límites por plan y métrica (null = ilimitado). Nota: Tabla_Plan_Entitlements.';

-- ── public.subscriptions ─────────────────────────────────────────────────────
create table public.subscriptions (
  id                       uuid primary key default gen_random_uuid(),
  tenant_id                uuid not null references public.tenants (id) on delete restrict,
  plan_id                  text not null references public.plans (id) on delete restrict,
  provider                 text not null default 'lemonsqueezy',
  provider_customer_id     text,
  provider_subscription_id text,
  status                   public.subscription_status not null,
  current_period_end       timestamptz,
  cancel_at                timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint subscriptions_provider check (provider in ('lemonsqueezy', 'manual')),
  constraint subscriptions_provider_subscription_id_key unique (provider_subscription_id)
);
comment on table public.subscriptions is 'Suscripción del tenant (máquina de estados Lemon Squeezy). Nota: Tabla_Subscriptions.';

create unique index subscriptions_one_live_per_tenant_uidx
  on public.subscriptions (tenant_id)
  where status in ('on_trial', 'active', 'past_due', 'paused');

-- ── platform.billing_webhook_events ──────────────────────────────────────────
create table platform.billing_webhook_events (
  id              bigint generated always as identity primary key,
  provider        text not null default 'lemonsqueezy',
  event_name      text not null,
  payload_sha256  text not null,
  payload         jsonb not null,
  signature_valid boolean not null,
  tenant_id       uuid references public.tenants (id) on delete set null,
  processed_at    timestamptz,
  error           text,
  received_at     timestamptz not null default now(),
  constraint billing_webhook_events_payload_sha256_key unique (payload_sha256),
  constraint billing_webhook_events_sha256_format check (payload_sha256 ~ '^[0-9a-f]{64}$')
);
comment on table platform.billing_webhook_events is 'Webhooks de pago idempotentes (sha256 del payload). Nota: Tabla_Billing_Webhook_Events.';

-- ── public.usage_counters ────────────────────────────────────────────────────
create table public.usage_counters (
  tenant_id    uuid not null references public.tenants (id) on delete cascade,
  metric       public.quota_metric not null,
  period_start date not null,
  used         integer not null default 0,
  updated_at   timestamptz not null default now(),
  primary key (tenant_id, metric, period_start),
  constraint usage_counters_used_non_negative check (used >= 0)
);
comment on table public.usage_counters is 'Consumo por tenant/métrica/periodo. Solo se escribe con consume_quota(). Nota: Tabla_Usage_Counters.';
