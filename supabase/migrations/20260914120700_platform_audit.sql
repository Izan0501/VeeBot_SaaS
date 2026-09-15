-- =============================================================================
-- 20260914120700_platform_audit.sql
-- Auditoría por tenant y formulario de contacto (plataforma).
-- Notas: memory/05-Modelo-Datos/Plataforma/*.md
-- =============================================================================

-- ── public.audit_logs ────────────────────────────────────────────────────────
create table public.audit_logs (
  id            bigint generated always as identity primary key,
  tenant_id     uuid not null references public.tenants (id) on delete cascade,
  actor_user_id uuid references auth.users (id) on delete set null,
  action        text not null,
  entity_type   text not null,
  entity_id     uuid,
  changes       jsonb,
  created_at    timestamptz not null default now(),
  constraint audit_logs_action_format check (action ~ '^[a-z_]+\.[a-z_]+$')
);
comment on table public.audit_logs is 'Auditoría append-only escrita por trigger audit_row. Nota: Tabla_Audit_Logs.';

-- ── platform.contact_submissions ─────────────────────────────────────────────
create table platform.contact_submissions (
  id         bigint generated always as identity primary key,
  first_name text not null,
  last_name  text not null,
  email      extensions.citext not null,
  message    text not null,
  created_at timestamptz not null default now(),
  constraint contact_submissions_first_name_length check (char_length(first_name) between 1 and 100),
  constraint contact_submissions_last_name_length check (char_length(last_name) between 1 and 100),
  constraint contact_submissions_email_format check (email::text ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint contact_submissions_message_length check (char_length(message) between 1 and 5000)
);
comment on table platform.contact_submissions is 'Mensajes del formulario público de contacto. Nota: Tabla_Contact_Submissions.';
