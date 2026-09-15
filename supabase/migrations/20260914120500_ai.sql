-- =============================================================================
-- 20260914120500_ai.sql
-- Artefactos de IA: prompts, logs, conversaciones, scoring, skills y Versus AI.
-- Solo el backend (service_role) escribe estas tablas (ADR-05).
-- Notas: memory/05-Modelo-Datos/IA/*.md · memory/02-Decisiones/ADR_05_IA_Solo_Backend.md
-- =============================================================================

-- ── platform.prompt_templates ────────────────────────────────────────────────
create table platform.prompt_templates (
  id                   uuid primary key default gen_random_uuid(),
  feature              public.ai_feature not null,
  version              integer not null,
  model                text not null default 'gemini-2.5-flash',
  system_prompt        text not null,
  user_prompt_template text not null,
  temperature          numeric(3, 2) not null,
  max_output_tokens    integer,
  response_schema      jsonb,
  is_active            boolean not null default false,
  created_at           timestamptz not null default now(),
  constraint prompt_templates_feature_version_key unique (feature, version),
  constraint prompt_templates_version_positive check (version > 0),
  constraint prompt_templates_temperature_range check (temperature between 0 and 2),
  constraint prompt_templates_max_tokens_positive check (max_output_tokens is null or max_output_tokens > 0)
);
comment on table platform.prompt_templates is 'Prompts versionados por feature (uno activo por feature). Nota: Tabla_Prompt_Templates.';

create unique index prompt_templates_active_uidx
  on platform.prompt_templates (feature)
  where is_active;

-- ── public.ai_requests (logs de IA) ──────────────────────────────────────────
create table public.ai_requests (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references public.tenants (id) on delete cascade,
  user_id            uuid references auth.users (id) on delete set null,
  feature            public.ai_feature not null,
  prompt_template_id uuid references platform.prompt_templates (id) on delete set null,
  provider           text not null default 'google',
  model              text not null,
  candidate_id       uuid,
  conversation_id    uuid,  -- FK agregada tras crear ai_conversations
  status             public.ai_request_status not null,
  attempt_count      smallint not null default 1,
  http_status        integer,
  error_code         text,
  error_message      text,
  finish_reason      text,
  prompt_tokens      integer,
  output_tokens      integer,
  thinking_tokens    integer,
  cached_tokens      integer,
  total_tokens       integer,
  latency_ms         integer,
  cost_usd           numeric(12, 6),
  request_sha256     text,
  created_at         timestamptz not null default now(),
  constraint ai_requests_tenant_id_id_key unique (tenant_id, id),
  constraint ai_requests_candidate_fk foreign key (tenant_id, candidate_id)
    references public.candidates (tenant_id, id) on delete set null (candidate_id),
  constraint ai_requests_attempt_count check (attempt_count >= 1),
  constraint ai_requests_tokens_non_negative check (
        coalesce(prompt_tokens, 0)   >= 0 and coalesce(output_tokens, 0) >= 0
    and coalesce(thinking_tokens, 0) >= 0 and coalesce(cached_tokens, 0) >= 0
    and coalesce(total_tokens, 0)    >= 0
  ),
  constraint ai_requests_latency_non_negative check (latency_ms is null or latency_ms >= 0),
  constraint ai_requests_cost_non_negative check (cost_usd is null or cost_usd >= 0),
  constraint ai_requests_sha256_format check (request_sha256 is null or request_sha256 ~ '^[0-9a-f]{64}$')
);
comment on table public.ai_requests is 'Log de cada llamada a Gemini (tokens, costo, latencia, estado). Sin prompts crudos. Nota: Tabla_AI_Requests.';

-- ── public.ai_conversations ──────────────────────────────────────────────────
create table public.ai_conversations (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants (id) on delete cascade,
  user_id         uuid not null references auth.users (id) on delete cascade,
  kind            public.conversation_kind not null,
  candidate_id    uuid,
  title           text,
  last_message_at timestamptz,
  legacy_mongo_id text,
  created_at      timestamptz not null default now(),
  constraint ai_conversations_tenant_id_id_key unique (tenant_id, id),
  constraint ai_conversations_legacy_mongo_id_key unique (legacy_mongo_id),
  constraint ai_conversations_candidate_fk foreign key (tenant_id, candidate_id)
    references public.candidates (tenant_id, id) on delete cascade,
  constraint ai_conversations_kind_candidate check ((kind = 'digital_twin') = (candidate_id is not null)),
  constraint ai_conversations_title_length check (title is null or char_length(title) <= 200)
);
comment on table public.ai_conversations is 'Hilos privados (Digital Twin / asistente) del usuario dueño. Nota: Tabla_AI_Conversations.';

create unique index ai_conversations_twin_uidx
  on public.ai_conversations (tenant_id, user_id, candidate_id)
  where kind = 'digital_twin';

create unique index ai_conversations_assistant_uidx
  on public.ai_conversations (tenant_id, user_id)
  where kind = 'dashboard_assistant';

alter table public.ai_requests
  add constraint ai_requests_conversation_fk foreign key (tenant_id, conversation_id)
  references public.ai_conversations (tenant_id, id) on delete set null (conversation_id);

-- ── public.ai_messages ───────────────────────────────────────────────────────
create table public.ai_messages (
  id                  bigint generated always as identity primary key,
  tenant_id           uuid not null,
  conversation_id     uuid not null,
  role                public.message_role not null,
  content             text not null,
  ai_request_id       uuid,
  retrieved_chunk_ids uuid[],
  created_at          timestamptz not null default now(),
  constraint ai_messages_conversation_fk foreign key (tenant_id, conversation_id)
    references public.ai_conversations (tenant_id, id) on delete cascade,
  constraint ai_messages_ai_request_fk foreign key (tenant_id, ai_request_id)
    references public.ai_requests (tenant_id, id) on delete set null (ai_request_id),
  constraint ai_messages_content_length check (char_length(content) <= 32000),
  constraint ai_messages_request_only_assistant check (role = 'assistant' or ai_request_id is null)
);
comment on table public.ai_messages is 'Mensajes de conversaciones IA (ordenar por id). Nota: Tabla_AI_Messages.';

-- ── public.candidate_analyses (scoring) ──────────────────────────────────────
create table public.candidate_analyses (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null,
  candidate_id       uuid not null,
  document_id        uuid,
  ai_request_id      uuid,
  prompt_template_id uuid not null references platform.prompt_templates (id) on delete restrict,
  inferred_role      text not null,
  role_family        text,
  score              smallint not null,
  summary            text not null,
  score_breakdown    jsonb,
  fit_tier           public.fit_tier not null,
  threshold_snapshot smallint not null,
  auto_rejected      boolean not null default false,
  raw_response       jsonb not null default '{}'::jsonb,
  is_current         boolean not null default true,
  created_at         timestamptz not null default now(),
  constraint candidate_analyses_tenant_id_id_key unique (tenant_id, id),
  constraint candidate_analyses_tenant_id_candidate_key unique (tenant_id, id, candidate_id),
  constraint candidate_analyses_candidate_fk foreign key (tenant_id, candidate_id)
    references public.candidates (tenant_id, id) on delete cascade,
  constraint candidate_analyses_document_fk foreign key (tenant_id, document_id, candidate_id)
    references public.candidate_documents (tenant_id, id, candidate_id) on delete set null (document_id),
  constraint candidate_analyses_ai_request_fk foreign key (tenant_id, ai_request_id)
    references public.ai_requests (tenant_id, id) on delete set null (ai_request_id),
  constraint candidate_analyses_role_length check (char_length(inferred_role) <= 200),
  constraint candidate_analyses_role_family_length check (role_family is null or char_length(role_family) <= 100),
  constraint candidate_analyses_score_range check (score between 0 and 100),
  constraint candidate_analyses_threshold_range check (threshold_snapshot between 0 and 100),
  constraint candidate_analyses_auto_rejected_low check (not auto_rejected or fit_tier = 'low')
);
comment on table public.candidate_analyses is 'Resultados de scoring versionados (uno is_current por candidato). Nota: Tabla_Candidate_Analyses.';

create unique index candidate_analyses_current_uidx
  on public.candidate_analyses (candidate_id)
  where is_current;

-- ── public.skills (catálogo por tenant) ──────────────────────────────────────
create table public.skills (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants (id) on delete cascade,
  name            text not null,
  normalized_name text not null,
  created_at      timestamptz not null default now(),
  constraint skills_tenant_id_id_key unique (tenant_id, id),
  constraint skills_tenant_normalized_key unique (tenant_id, normalized_name),
  constraint skills_name_length check (char_length(name) between 1 and 100),
  constraint skills_normalized_format check (
    char_length(normalized_name) between 1 and 100 and normalized_name = lower(normalized_name)
  )
);
comment on table public.skills is 'Catálogo de skills por tenant (evita fuga entre tenants). Nota: Tabla_Skills.';

-- ── public.candidate_skills ──────────────────────────────────────────────────
create table public.candidate_skills (
  tenant_id    uuid not null,
  candidate_id uuid not null,
  skill_id     uuid not null,
  analysis_id  uuid not null,
  position     smallint not null,
  primary key (candidate_id, skill_id),
  constraint candidate_skills_candidate_fk foreign key (tenant_id, candidate_id)
    references public.candidates (tenant_id, id) on delete cascade,
  constraint candidate_skills_skill_fk foreign key (tenant_id, skill_id)
    references public.skills (tenant_id, id) on delete cascade,
  constraint candidate_skills_analysis_fk foreign key (tenant_id, analysis_id, candidate_id)
    references public.candidate_analyses (tenant_id, id, candidate_id) on delete cascade,
  constraint candidate_skills_position_non_negative check (position >= 0)
);
comment on table public.candidate_skills is 'Skills del análisis vigente de cada candidato. Nota: Tabla_Candidate_Skills.';

-- ── public.candidate_comparisons (Versus AI) ─────────────────────────────────
create table public.candidate_comparisons (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null,
  candidate_a_id      uuid not null,
  candidate_b_id      uuid not null,
  analysis_a_id       uuid not null,
  analysis_b_id       uuid not null,
  winner_candidate_id uuid,
  reason              text not null,
  verdict             text not null,
  prompt_template_id  uuid not null references platform.prompt_templates (id) on delete restrict,
  ai_request_id       uuid,
  requested_by        uuid references auth.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  constraint candidate_comparisons_tenant_id_id_key unique (tenant_id, id),
  constraint comparisons_cache_key unique (tenant_id, analysis_a_id, analysis_b_id, prompt_template_id),
  constraint comparisons_distinct_candidates check (candidate_a_id <> candidate_b_id),
  constraint comparisons_winner_valid check (
    winner_candidate_id is null or winner_candidate_id in (candidate_a_id, candidate_b_id)
  ),
  constraint comparisons_reason_length check (char_length(reason) <= 200),
  constraint comparisons_candidate_a_fk foreign key (tenant_id, candidate_a_id)
    references public.candidates (tenant_id, id) on delete cascade,
  constraint comparisons_candidate_b_fk foreign key (tenant_id, candidate_b_id)
    references public.candidates (tenant_id, id) on delete cascade,
  constraint comparisons_analysis_a_fk foreign key (tenant_id, analysis_a_id, candidate_a_id)
    references public.candidate_analyses (tenant_id, id, candidate_id) on delete cascade,
  constraint comparisons_analysis_b_fk foreign key (tenant_id, analysis_b_id, candidate_b_id)
    references public.candidate_analyses (tenant_id, id, candidate_id) on delete cascade,
  constraint comparisons_ai_request_fk foreign key (tenant_id, ai_request_id)
    references public.ai_requests (tenant_id, id) on delete set null (ai_request_id)
);
comment on table public.candidate_comparisons is 'Resultados Versus AI con caché por análisis+prompt. Nota: Tabla_Versus_AI.';

-- ── public.comparison_advantages ─────────────────────────────────────────────
create table public.comparison_advantages (
  id            bigint generated always as identity primary key,
  tenant_id     uuid not null,
  comparison_id uuid not null,
  side          char(1) not null,
  position      smallint not null,
  text          text not null,
  constraint comparison_advantages_comparison_fk foreign key (tenant_id, comparison_id)
    references public.candidate_comparisons (tenant_id, id) on delete cascade,
  constraint comparison_advantages_position_key unique (comparison_id, side, position),
  constraint comparison_advantages_side check (side in ('A', 'B')),
  constraint comparison_advantages_position_non_negative check (position >= 0),
  constraint comparison_advantages_text_length check (char_length(text) <= 500)
);
comment on table public.comparison_advantages is 'Ventajas A/B de cada comparación (3NF). Nota: Tabla_Comparison_Advantages.';
