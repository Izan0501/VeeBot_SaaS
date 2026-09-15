-- =============================================================================
-- 20260914120200_tenancy.sql
-- Identidad y multi-tenancy.
-- Notas: memory/05-Modelo-Datos/Tenancy/*.md · memory/02-Decisiones/ADR_02_Tenant_Obligatorio.md
-- =============================================================================

-- ── platform.reserved_subdomains ─────────────────────────────────────────────
create table platform.reserved_subdomains (
  subdomain extensions.citext primary key
);
comment on table platform.reserved_subdomains is 'Subdominios que ningún tenant puede usar. Nota: Tabla_Reserved_Subdomains.';

-- ── public.tenants ───────────────────────────────────────────────────────────
create table public.tenants (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  subdomain       extensions.citext not null,
  kind            public.tenant_kind   not null default 'organization',
  status          public.tenant_status not null default 'active',
  created_by      uuid references auth.users (id) on delete set null,
  deleted_at      timestamptz,
  legacy_mongo_id text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint tenants_subdomain_key unique (subdomain),
  constraint tenants_legacy_mongo_id_key unique (legacy_mongo_id),
  constraint tenants_name_length check (char_length(name) between 2 and 100),
  constraint tenants_subdomain_format check (subdomain::text ~ '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$'),
  constraint tenants_deleted_at_consistency check ((status = 'pending_deletion') = (deleted_at is not null))
);
comment on table public.tenants is 'Raíz multi-tenant (organization | personal). Nota: Tabla_Tenants.';

-- ── public.tenant_branding (1:1) ─────────────────────────────────────────────
create table public.tenant_branding (
  tenant_id       uuid primary key references public.tenants (id) on delete cascade,
  logo_path       text,
  primary_color   text not null default '#6366F1',
  accent_color    text not null default '#A855F7',
  secondary_color text not null default '#3B82F6',
  theme_mode      text not null default 'system',
  updated_at      timestamptz not null default now(),
  constraint tenant_branding_primary_hex   check (primary_color   ~ '^#(?:[0-9a-fA-F]{3}){1,2}$'),
  constraint tenant_branding_accent_hex    check (accent_color    ~ '^#(?:[0-9a-fA-F]{3}){1,2}$'),
  constraint tenant_branding_secondary_hex check (secondary_color ~ '^#(?:[0-9a-fA-F]{3}){1,2}$'),
  constraint tenant_branding_theme_mode    check (theme_mode in ('light', 'dark', 'system'))
);
comment on table public.tenant_branding is 'Branding visual del tenant (seguro para exponer vía get_tenant_branding). Nota: Tabla_Tenant_Branding.';

-- ── public.tenant_settings (1:1) ─────────────────────────────────────────────
create table public.tenant_settings (
  tenant_id           uuid primary key references public.tenants (id) on delete cascade,
  ai_niche            text not null default 'General / Múltiples Industrias',
  min_score_threshold smallint not null default 70,
  medium_band_width   smallint not null default 20,
  auto_reject_enabled boolean not null default false,
  data_retention_days integer,
  default_locale      text not null default 'es',
  email_from_name     text,
  email_reply_to      extensions.citext,
  updated_at          timestamptz not null default now(),
  constraint tenant_settings_ai_niche_length   check (char_length(ai_niche) <= 120),
  constraint tenant_settings_threshold_range   check (min_score_threshold between 0 and 100),
  constraint tenant_settings_band_range        check (medium_band_width between 0 and 100),
  constraint tenant_settings_retention_positive check (data_retention_days is null or data_retention_days > 0),
  constraint tenant_settings_locale_format     check (default_locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  constraint tenant_settings_from_name_length  check (email_from_name is null or char_length(email_from_name) <= 100),
  constraint tenant_settings_reply_to_format   check (email_reply_to is null or email_reply_to::text ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);
comment on table public.tenant_settings is 'Umbral de scoring, auto-rechazo, nicho IA, retención y remitente. Nota: Tabla_Tenant_Settings.';

-- ── public.profiles ──────────────────────────────────────────────────────────
create table public.profiles (
  id                    uuid primary key references auth.users (id) on delete cascade,
  full_name             text not null default '',
  avatar_path           text,
  locale                text not null default 'es',
  last_active_tenant_id uuid references public.tenants (id) on delete set null,
  legacy_mongo_id       text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint profiles_legacy_mongo_id_key unique (legacy_mongo_id),
  constraint profiles_full_name_length check (char_length(full_name) <= 200),
  constraint profiles_locale_format check (locale ~ '^[a-z]{2}(-[A-Z]{2})?$')
);
comment on table public.profiles is 'Perfil 1:1 de auth.users (el email vive en auth.users). Nota: Tabla_Profiles.';

-- ── public.tenant_memberships ────────────────────────────────────────────────
create table public.tenant_memberships (
  tenant_id  uuid not null references public.tenants (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       public.tenant_role not null,
  status     public.membership_status not null default 'active',
  invited_by uuid references auth.users (id) on delete set null,
  joined_at  timestamptz,
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
comment on table public.tenant_memberships is 'Rol del usuario en cada tenant. Base de los helpers RLS. Nota: Tabla_Tenant_Memberships.';

-- ── public.tenant_invitations ────────────────────────────────────────────────
create table public.tenant_invitations (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants (id) on delete cascade,
  email       extensions.citext not null,
  role        public.tenant_role not null,
  token_hash  text not null,
  invited_by  uuid references auth.users (id) on delete set null,
  expires_at  timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at  timestamptz not null default now(),
  constraint tenant_invitations_token_hash_key unique (token_hash),
  constraint tenant_invitations_not_owner check (role <> 'owner'),
  constraint tenant_invitations_token_hash_format check (token_hash ~ '^[0-9a-f]{64}$'),
  constraint tenant_invitations_email_format check (email::text ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);
comment on table public.tenant_invitations is 'Invitaciones (solo hash sha256 del token). Nota: Tabla_Tenant_Invitations.';

create unique index tenant_invitations_pending_uidx
  on public.tenant_invitations (tenant_id, email)
  where accepted_at is null;
