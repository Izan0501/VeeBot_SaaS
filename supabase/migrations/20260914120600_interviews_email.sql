-- =============================================================================
-- 20260914120600_interviews_email.sql
-- Entrevistas, plantillas de email (sistema + tenant), outbox y eventos.
-- Notas: memory/05-Modelo-Datos/Email_y_Entrevistas/*.md · memory/08-Integraciones/Flujo_Emails.md
-- =============================================================================

-- ── public.interviews ────────────────────────────────────────────────────────
create table public.interviews (
  id                   uuid primary key default gen_random_uuid(),
  tenant_id            uuid not null,
  candidate_id         uuid not null,
  interviewer_user_id  uuid references auth.users (id) on delete set null,
  scheduled_by         uuid references auth.users (id) on delete set null,
  interview_type       text not null default 'screening',
  status               public.interview_status not null default 'proposed',
  scheduled_at         timestamptz,
  duration_minutes     smallint,
  meeting_url          text,
  location             text,
  outcome_notes        text,
  twin_conversation_id uuid,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint interviews_tenant_id_id_key unique (tenant_id, id),
  constraint interviews_candidate_fk foreign key (tenant_id, candidate_id)
    references public.candidates (tenant_id, id) on delete cascade,
  constraint interviews_twin_conversation_fk foreign key (tenant_id, twin_conversation_id)
    references public.ai_conversations (tenant_id, id) on delete set null (twin_conversation_id),
  constraint interviews_type check (interview_type in ('screening', 'technical', 'cultural', 'final')),
  constraint interviews_scheduled_requires_date check (status <> 'scheduled' or scheduled_at is not null),
  constraint interviews_duration_range check (duration_minutes is null or duration_minutes between 5 and 480),
  constraint interviews_meeting_url_format check (meeting_url is null or meeting_url ~* '^https?://'),
  constraint interviews_location_length check (location is null or char_length(location) <= 300)
);
comment on table public.interviews is 'Entrevistas del pipeline (invitación por email / preparación con Twin). Nota: Tabla_Entrevistas.';

-- ── public.email_templates ───────────────────────────────────────────────────
create table public.email_templates (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         uuid references public.tenants (id) on delete cascade,
  template_key      text not null,
  locale            text not null default 'es',
  subject           text not null,
  body_text         text not null,
  allowed_variables text[] not null default array['name', 'role', 'score', 'company'],
  version           integer not null default 1,
  is_active         boolean not null default true,
  updated_by        uuid references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint email_templates_tenant_id_id_key unique (tenant_id, id),
  constraint email_templates_key_locale_key unique nulls not distinct (tenant_id, template_key, locale),
  constraint email_templates_key check (template_key in ('interview_invitation', 'rejection', 'talent_report')),
  constraint email_templates_locale_format check (locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  constraint email_templates_subject_length check (char_length(subject) between 1 and 250),
  constraint email_templates_body_length check (char_length(body_text) between 1 and 20000),
  constraint email_templates_version_positive check (version > 0)
);
comment on table public.email_templates is 'Plantillas (tenant_id NULL = sistema). Nota: Tabla_Plantillas_Email.';

-- ── public.email_messages (outbox + log) ─────────────────────────────────────
create table public.email_messages (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references public.tenants (id) on delete cascade,
  template_id         uuid references public.email_templates (id) on delete set null,
  template_version    integer,
  candidate_id        uuid,
  interview_id        uuid,
  sent_by             uuid references auth.users (id) on delete set null,
  to_email            extensions.citext not null,
  fallback_to_sender  boolean not null default false,
  subject_rendered    text not null,
  body_html_rendered  text not null,
  status              public.email_status not null default 'queued',
  provider            text not null default 'smtp_gmail',
  provider_message_id text,
  attempts            smallint not null default 0,
  last_error          text,
  queued_at           timestamptz not null default now(),
  sent_at             timestamptz,
  created_at          timestamptz not null default now(),
  constraint email_messages_tenant_id_id_key unique (tenant_id, id),
  constraint email_messages_candidate_fk foreign key (tenant_id, candidate_id)
    references public.candidates (tenant_id, id) on delete set null (candidate_id),
  constraint email_messages_interview_fk foreign key (tenant_id, interview_id)
    references public.interviews (tenant_id, id) on delete set null (interview_id),
  constraint email_messages_to_email_format check (to_email::text ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  constraint email_messages_attempts_non_negative check (attempts >= 0),
  constraint email_messages_sent_at_consistency check (status not in ('sent', 'delivered') or sent_at is not null)
);
comment on table public.email_messages is 'Outbox + log de emails (render escapado). Nota: Tabla_Email_Messages.';

alter table public.candidate_stage_events
  add constraint stage_events_email_message_fk foreign key (tenant_id, email_message_id)
  references public.email_messages (tenant_id, id) on delete set null (email_message_id);

-- ── public.email_events ──────────────────────────────────────────────────────
create table public.email_events (
  id               bigint generated always as identity primary key,
  tenant_id        uuid not null,
  email_message_id uuid not null,
  event_type       text not null,
  payload          jsonb,
  occurred_at      timestamptz not null,
  created_at       timestamptz not null default now(),
  constraint email_events_message_fk foreign key (tenant_id, email_message_id)
    references public.email_messages (tenant_id, id) on delete cascade,
  constraint email_events_type check (event_type in ('delivered', 'opened', 'clicked', 'bounced', 'complained'))
);
comment on table public.email_events is 'Eventos del proveedor de email (webhooks). Nota: Tabla_Email_Events.';
