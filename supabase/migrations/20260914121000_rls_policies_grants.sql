-- =============================================================================
-- 20260914121000_rls_policies_grants.sql
-- RLS al 100 %, privilegios mínimos y políticas por tenant / rol / dueño.
-- Notas: memory/06-Seguridad/RLS_Matriz.md · RLS_Patrones.md · RLS_Base_y_Grants.md
--        memory/02-Decisiones/ADR_04_Visibilidad_Pool_Chats_Privados.md · ADR_05_IA_Solo_Backend.md
-- =============================================================================

-- ═════════════════════════════════════════════════════════════════════════════
-- 1. RLS explícita en todas las tablas
-- ═════════════════════════════════════════════════════════════════════════════
alter table public.tenants                   enable row level security;
alter table public.tenant_branding           enable row level security;
alter table public.tenant_settings           enable row level security;
alter table public.profiles                  enable row level security;
alter table public.tenant_memberships        enable row level security;
alter table public.tenant_invitations        enable row level security;
alter table public.plans                     enable row level security;
alter table public.plan_entitlements         enable row level security;
alter table public.subscriptions             enable row level security;
alter table public.usage_counters            enable row level security;
alter table public.candidates                enable row level security;
alter table public.candidate_documents       enable row level security;
alter table public.candidate_document_chunks enable row level security;
alter table public.candidate_stage_events    enable row level security;
alter table public.ai_requests               enable row level security;
alter table public.ai_conversations          enable row level security;
alter table public.ai_messages               enable row level security;
alter table public.candidate_analyses        enable row level security;
alter table public.skills                    enable row level security;
alter table public.candidate_skills          enable row level security;
alter table public.candidate_comparisons     enable row level security;
alter table public.comparison_advantages     enable row level security;
alter table public.interviews                enable row level security;
alter table public.email_templates           enable row level security;
alter table public.email_messages            enable row level security;
alter table public.email_events              enable row level security;
alter table public.audit_logs                enable row level security;

-- platform: RLS activa sin políticas (solo service_role, que la ignora)
alter table platform.reserved_subdomains    enable row level security;
alter table platform.billing_webhook_events enable row level security;
alter table platform.vector_indexes         enable row level security;
alter table platform.prompt_templates       enable row level security;
alter table platform.contact_submissions    enable row level security;

-- ═════════════════════════════════════════════════════════════════════════════
-- 2. Privilegios: revocar todo y conceder lo mínimo
-- ═════════════════════════════════════════════════════════════════════════════
revoke all on all tables    in schema public   from anon, authenticated;
revoke all on all sequences in schema public   from anon, authenticated;
revoke all on all tables    in schema platform from public, anon, authenticated;
revoke all on all sequences in schema platform from public, anon, authenticated;

grant all on all tables in schema public   to service_role;
grant all on all tables in schema platform to service_role;
grant usage, select on all sequences in schema public   to service_role;
grant usage, select on all sequences in schema platform to service_role;

-- Lectura (filtrada por RLS). Incluye la vista v_candidate_list.
grant select on all tables in schema public to authenticated;
grant select on public.plans, public.plan_entitlements to anon;

-- Escritura de authenticated (ADR-05: nunca artefactos de IA, logs, cuotas ni billing)
grant insert, delete on public.candidates to authenticated;
grant update (full_name, email, phone, pipeline_stage) on public.candidates to authenticated;

grant update (name) on public.tenants to authenticated;
grant update (logo_path, primary_color, accent_color, secondary_color, theme_mode) on public.tenant_branding to authenticated;
grant update (ai_niche, min_score_threshold, medium_band_width, auto_reject_enabled,
              data_retention_days, default_locale, email_from_name, email_reply_to) on public.tenant_settings to authenticated;
grant update (full_name, avatar_path, locale, last_active_tenant_id) on public.profiles to authenticated;

grant insert, delete on public.tenant_memberships to authenticated;
grant update (role, status) on public.tenant_memberships to authenticated;
grant insert, delete on public.tenant_invitations to authenticated;

grant insert, delete on public.interviews to authenticated;
grant update (interviewer_user_id, interview_type, status, scheduled_at, duration_minutes,
              meeting_url, location, outcome_notes, twin_conversation_id) on public.interviews to authenticated;

grant insert, delete on public.email_templates to authenticated;
grant update (subject, body_text, allowed_variables, is_active, version) on public.email_templates to authenticated;

grant delete on public.ai_conversations to authenticated;

-- ═════════════════════════════════════════════════════════════════════════════
-- 3. Políticas
-- ═════════════════════════════════════════════════════════════════════════════

-- ── tenants ──────────────────────────────────────────────────────────────────
create policy members_select_tenants on public.tenants
  for select to authenticated
  using ( id in (select private.user_tenant_ids()) );

create policy admins_update_tenants on public.tenants
  for update to authenticated
  using      ( id in (select private.user_tenant_ids_with_role('{owner,admin}')) )
  with check ( id in (select private.user_tenant_ids_with_role('{owner,admin}')) );

-- ── tenant_branding / tenant_settings ────────────────────────────────────────
create policy members_select_tenant_branding on public.tenant_branding
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy admins_update_tenant_branding on public.tenant_branding
  for update to authenticated
  using      ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}')) )
  with check ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}')) );

create policy members_select_tenant_settings on public.tenant_settings
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy admins_update_tenant_settings on public.tenant_settings
  for update to authenticated
  using      ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}')) )
  with check ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}')) );

-- ── profiles ─────────────────────────────────────────────────────────────────
create policy self_or_team_select_profiles on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or id in (
      select m.user_id
      from public.tenant_memberships m
      where m.tenant_id in (select private.user_tenant_ids())
    )
  );

create policy self_update_profiles on public.profiles
  for update to authenticated
  using ( id = (select auth.uid()) )
  with check (
    id = (select auth.uid())
    and (last_active_tenant_id is null or last_active_tenant_id in (select private.user_tenant_ids()))
  );

-- ── tenant_memberships ───────────────────────────────────────────────────────
create policy members_select_tenant_memberships on public.tenant_memberships
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

-- Solo un owner puede crear/modificar/eliminar memberships con rol owner
create policy admins_insert_tenant_memberships on public.tenant_memberships
  for insert to authenticated
  with check (
    tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}'))
    and (role <> 'owner' or tenant_id in (select private.user_tenant_ids_with_role('{owner}')))
  );

create policy admins_update_tenant_memberships on public.tenant_memberships
  for update to authenticated
  using (
    tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}'))
    and (role <> 'owner' or tenant_id in (select private.user_tenant_ids_with_role('{owner}')))
  )
  with check (
    tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}'))
    and (role <> 'owner' or tenant_id in (select private.user_tenant_ids_with_role('{owner}')))
  );

create policy admins_delete_tenant_memberships on public.tenant_memberships
  for delete to authenticated
  using (
    tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}'))
    and (role <> 'owner' or tenant_id in (select private.user_tenant_ids_with_role('{owner}')))
  );

-- Un miembro puede abandonar el tenant (guard_last_owner protege al último owner)
create policy self_delete_tenant_memberships on public.tenant_memberships
  for delete to authenticated
  using ( user_id = (select auth.uid()) );

-- ── tenant_invitations ───────────────────────────────────────────────────────
create policy members_select_tenant_invitations on public.tenant_invitations
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy admins_insert_tenant_invitations on public.tenant_invitations
  for insert to authenticated
  with check (
    tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}'))
    and invited_by = (select auth.uid())
  );

create policy admins_delete_tenant_invitations on public.tenant_invitations
  for delete to authenticated
  using ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}')) );

-- ── plans / plan_entitlements (catálogo público) ─────────────────────────────
create policy public_select_plans on public.plans
  for select to anon, authenticated
  using ( is_active );

create policy public_select_plan_entitlements on public.plan_entitlements
  for select to anon, authenticated
  using ( true );

-- ── subscriptions / usage_counters (lectura miembros; escritura backend) ─────
create policy members_select_subscriptions on public.subscriptions
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy members_select_usage_counters on public.usage_counters
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

-- ── candidates ───────────────────────────────────────────────────────────────
create policy members_select_candidates on public.candidates
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy writers_insert_candidates on public.candidates
  for insert to authenticated
  with check (
    tenant_id in (select private.user_tenant_ids_with_role('{owner,admin,recruiter}'))
    and uploaded_by = (select auth.uid())
  );

create policy writers_update_candidates on public.candidates
  for update to authenticated
  using      ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin,recruiter}')) )
  with check ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin,recruiter}')) );

create policy admins_or_uploader_delete_candidates on public.candidates
  for delete to authenticated
  using (
    tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}'))
    or (
      uploaded_by = (select auth.uid())
      and tenant_id in (select private.user_tenant_ids_with_role('{recruiter}'))
    )
  );

-- ── Artefactos compartidos del tenant (solo lectura para authenticated) ──────
create policy members_select_candidate_documents on public.candidate_documents
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy members_select_candidate_document_chunks on public.candidate_document_chunks
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy members_select_candidate_stage_events on public.candidate_stage_events
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy members_select_candidate_analyses on public.candidate_analyses
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy members_select_skills on public.skills
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy members_select_candidate_skills on public.candidate_skills
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy members_select_candidate_comparisons on public.candidate_comparisons
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy members_select_comparison_advantages on public.comparison_advantages
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy members_select_email_messages on public.email_messages
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy members_select_email_events on public.email_events
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

-- ── interviews ───────────────────────────────────────────────────────────────
create policy members_select_interviews on public.interviews
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids()) );

create policy writers_insert_interviews on public.interviews
  for insert to authenticated
  with check (
    tenant_id in (select private.user_tenant_ids_with_role('{owner,admin,recruiter}'))
    and scheduled_by = (select auth.uid())
  );

create policy writers_update_interviews on public.interviews
  for update to authenticated
  using      ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin,recruiter}')) )
  with check ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin,recruiter}')) );

create policy admins_delete_interviews on public.interviews
  for delete to authenticated
  using ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}')) );

-- ── Conversaciones IA privadas (ADR-04) ──────────────────────────────────────
create policy owner_select_ai_conversations on public.ai_conversations
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and tenant_id in (select private.user_tenant_ids())
  );

create policy owner_delete_ai_conversations on public.ai_conversations
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and tenant_id in (select private.user_tenant_ids())
  );

create policy owner_select_ai_messages on public.ai_messages
  for select to authenticated
  using (
    tenant_id in (select private.user_tenant_ids())
    and conversation_id in (
      select c.id
      from public.ai_conversations c
      where c.user_id = (select auth.uid())
    )
  );

-- ── Logs de IA y auditoría (owner/admin) ─────────────────────────────────────
create policy admins_select_ai_requests on public.ai_requests
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}')) );

create policy admins_select_audit_logs on public.audit_logs
  for select to authenticated
  using ( tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}')) );

-- ── email_templates (sistema + tenant) ───────────────────────────────────────
create policy members_select_email_templates on public.email_templates
  for select to authenticated
  using ( tenant_id is null or tenant_id in (select private.user_tenant_ids()) );

create policy admins_insert_email_templates on public.email_templates
  for insert to authenticated
  with check (
    tenant_id is not null
    and tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}'))
  );

create policy admins_update_email_templates on public.email_templates
  for update to authenticated
  using (
    tenant_id is not null
    and tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}'))
  )
  with check (
    tenant_id is not null
    and tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}'))
  );

create policy admins_delete_email_templates on public.email_templates
  for delete to authenticated
  using (
    tenant_id is not null
    and tenant_id in (select private.user_tenant_ids_with_role('{owner,admin}'))
  );
