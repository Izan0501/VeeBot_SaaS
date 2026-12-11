-- =============================================================================
-- 20260914120800_indexes_views.sql
-- Índices (FKs, RLS, consultas) y vista de listado de candidatos.
-- Notas: memory/05-Modelo-Datos/Indices.md · memory/05-Modelo-Datos/Candidatos/Vista_Candidate_List.md
-- =============================================================================

-- ── Tenancy ──────────────────────────────────────────────────────────────────
create index tenants_created_by_idx on public.tenants (created_by);
create index profiles_last_active_tenant_idx on public.profiles (last_active_tenant_id);
create index tenant_memberships_user_idx on public.tenant_memberships (user_id) include (tenant_id, role, status);
create index tenant_memberships_invited_by_idx on public.tenant_memberships (invited_by) where invited_by is not null;
create index tenant_invitations_tenant_idx on public.tenant_invitations (tenant_id);
create index tenant_invitations_invited_by_idx on public.tenant_invitations (invited_by) where invited_by is not null;

-- ── Billing ──────────────────────────────────────────────────────────────────
create index subscriptions_tenant_idx on public.subscriptions (tenant_id);
create index subscriptions_plan_idx on public.subscriptions (plan_id);
create index billing_webhook_events_tenant_idx on platform.billing_webhook_events (tenant_id) where tenant_id is not null;

-- ── Candidatos ───────────────────────────────────────────────────────────────
create index candidates_tenant_created_idx on public.candidates (tenant_id, created_at desc);
create index candidates_tenant_stage_idx on public.candidates (tenant_id, pipeline_stage);
create index candidates_full_name_trgm_idx on public.candidates using gin (full_name extensions.gin_trgm_ops);
create index candidates_expires_at_idx on public.candidates (expires_at) where expires_at is not null;
create index candidates_uploaded_by_idx on public.candidates (uploaded_by) where uploaded_by is not null;

create index candidate_documents_candidate_idx on public.candidate_documents (tenant_id, candidate_id);
create index candidate_documents_uploaded_by_idx on public.candidate_documents (uploaded_by) where uploaded_by is not null;

create index chunks_document_idx on public.candidate_document_chunks (tenant_id, document_id, candidate_id);
create index chunks_pending_sync_idx on public.candidate_document_chunks (sync_status) where sync_status <> 'synced';
create index chunks_vector_index_idx on public.candidate_document_chunks (vector_index_id);

create index stage_events_candidate_idx on public.candidate_stage_events (tenant_id, candidate_id, created_at desc);
create index stage_events_email_message_idx on public.candidate_stage_events (tenant_id, email_message_id) where email_message_id is not null;
create index stage_events_actor_idx on public.candidate_stage_events (actor_user_id) where actor_user_id is not null;

-- ── IA ───────────────────────────────────────────────────────────────────────
create index ai_requests_tenant_created_idx on public.ai_requests (tenant_id, created_at desc);
create index ai_requests_tenant_feature_idx on public.ai_requests (tenant_id, feature, created_at desc);
create index ai_requests_created_brin_idx on public.ai_requests using brin (created_at);
create index ai_requests_candidate_idx on public.ai_requests (tenant_id, candidate_id) where candidate_id is not null;
create index ai_requests_conversation_idx on public.ai_requests (tenant_id, conversation_id) where conversation_id is not null;
create index ai_requests_user_idx on public.ai_requests (user_id) where user_id is not null;
create index ai_requests_prompt_template_idx on public.ai_requests (prompt_template_id) where prompt_template_id is not null;

create index ai_conversations_owner_idx on public.ai_conversations (tenant_id, user_id, kind);
create index ai_conversations_candidate_idx on public.ai_conversations (tenant_id, candidate_id) where candidate_id is not null;
create index ai_conversations_user_idx on public.ai_conversations (user_id);

create index ai_messages_conversation_idx on public.ai_messages (tenant_id, conversation_id, id);
create index ai_messages_ai_request_idx on public.ai_messages (tenant_id, ai_request_id) where ai_request_id is not null;

create index candidate_analyses_tenant_score_idx on public.candidate_analyses (tenant_id, score desc) where is_current;
create index candidate_analyses_role_family_idx on public.candidate_analyses (tenant_id, role_family) where is_current;
create index candidate_analyses_candidate_idx on public.candidate_analyses (tenant_id, candidate_id);
create index candidate_analyses_document_idx on public.candidate_analyses (tenant_id, document_id) where document_id is not null;
create index candidate_analyses_ai_request_idx on public.candidate_analyses (tenant_id, ai_request_id) where ai_request_id is not null;
create index candidate_analyses_prompt_template_idx on public.candidate_analyses (prompt_template_id);

create index candidate_skills_skill_idx on public.candidate_skills (tenant_id, skill_id);
create index candidate_skills_candidate_idx on public.candidate_skills (tenant_id, candidate_id);
create index candidate_skills_analysis_idx on public.candidate_skills (tenant_id, analysis_id, candidate_id);

create index comparisons_tenant_created_idx on public.candidate_comparisons (tenant_id, created_at desc);
create index comparisons_candidate_a_idx on public.candidate_comparisons (tenant_id, candidate_a_id);
create index comparisons_candidate_b_idx on public.candidate_comparisons (tenant_id, candidate_b_id);
create index comparisons_analysis_a_idx on public.candidate_comparisons (tenant_id, analysis_a_id, candidate_a_id);
create index comparisons_analysis_b_idx on public.candidate_comparisons (tenant_id, analysis_b_id, candidate_b_id);
create index comparisons_ai_request_idx on public.candidate_comparisons (tenant_id, ai_request_id) where ai_request_id is not null;
create index comparisons_requested_by_idx on public.candidate_comparisons (requested_by) where requested_by is not null;
create index comparisons_prompt_template_idx on public.candidate_comparisons (prompt_template_id);

create index comparison_advantages_comparison_idx on public.comparison_advantages (tenant_id, comparison_id);

-- ── Entrevistas y email ──────────────────────────────────────────────────────
create index interviews_candidate_idx on public.interviews (tenant_id, candidate_id);
create index interviews_scheduled_idx on public.interviews (tenant_id, scheduled_at) where scheduled_at is not null;
create index interviews_twin_conversation_idx on public.interviews (tenant_id, twin_conversation_id) where twin_conversation_id is not null;
create index interviews_interviewer_idx on public.interviews (interviewer_user_id) where interviewer_user_id is not null;
create index interviews_scheduled_by_idx on public.interviews (scheduled_by) where scheduled_by is not null;

create index email_templates_updated_by_idx on public.email_templates (updated_by) where updated_by is not null;

create index email_messages_tenant_created_idx on public.email_messages (tenant_id, created_at desc);
create index email_messages_outbox_idx on public.email_messages (status, queued_at) where status in ('queued', 'sending');
create index email_messages_candidate_idx on public.email_messages (tenant_id, candidate_id) where candidate_id is not null;
create index email_messages_interview_idx on public.email_messages (tenant_id, interview_id) where interview_id is not null;
create index email_messages_template_idx on public.email_messages (template_id) where template_id is not null;
create index email_messages_sent_by_idx on public.email_messages (sent_by) where sent_by is not null;

create index email_events_message_idx on public.email_events (tenant_id, email_message_id);

-- ── Auditoría ────────────────────────────────────────────────────────────────
create index audit_logs_tenant_created_idx on public.audit_logs (tenant_id, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_user_id) where actor_user_id is not null;

-- ── Vista: listado de candidatos (respeta RLS de las tablas base) ────────────
-- R26: skills y último documento se pre-agregan con joins agrupados (no LATERAL
-- por fila). El filtro tenant_id = :x se propaga a las subconsultas por
-- equivalencia del join, evitando N sub-planes (medido: ~65 ms → ver bitácora).
create view public.v_candidate_list
with (security_invoker = true)
as
select
  c.id,
  c.tenant_id,
  c.full_name,
  c.email,
  c.phone,
  c.source,
  c.pipeline_stage,
  c.stage_changed_at,
  c.uploaded_by,
  c.expires_at,
  c.created_at,
  c.updated_at,
  a.id          as analysis_id,
  a.inferred_role,
  a.role_family,
  a.score,
  a.summary,
  a.fit_tier,
  a.auto_rejected,
  a.created_at  as analyzed_at,
  coalesce(sk.skills, '{}'::text[]) as skills,
  doc.processing_status
from public.candidates c
left join public.candidate_analyses a
  on a.tenant_id = c.tenant_id
 and a.candidate_id = c.id
 and a.is_current
left join (
  select cs.tenant_id,
         cs.candidate_id,
         array_agg(s.name order by cs.position) as skills
  from public.candidate_skills cs
  join public.skills s
    on s.tenant_id = cs.tenant_id
   and s.id = cs.skill_id
  group by cs.tenant_id, cs.candidate_id
) sk
  on sk.tenant_id = c.tenant_id
 and sk.candidate_id = c.id
left join (
  select distinct on (d.tenant_id, d.candidate_id)
         d.tenant_id,
         d.candidate_id,
         d.processing_status
  from public.candidate_documents d
  order by d.tenant_id, d.candidate_id, d.created_at desc
) doc
  on doc.tenant_id = c.tenant_id
 and doc.candidate_id = c.id;

comment on view public.v_candidate_list is 'Listado de candidatos + análisis vigente + skills (security_invoker). Nota: Vista_Candidate_List.';
