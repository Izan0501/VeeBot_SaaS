---
tipo: verificacion
dominio: verificacion
estado: verificado-local
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, verificacion, catalogo, inventario]
---

# 🗂️ Inventario del catálogo

> [!info] Nota generada, no se edita a mano
> Salida de las consultas del final sobre la base local, después de `supabase db reset` (2026-09-15).
> Las notas de diseño explican el porqué; esta nota lista el **nombre exacto** de cada objeto para encontrarlo.
> Si cambia una migración, se vuelve a generar.

Ver [[Checklist_Verificacion]] · [[RLS_Matriz]] · [[Indices]] · [[Relaciones_y_Cascadas]] · [[Migraciones_SQL]]

## Resumen
| Objeto | Cantidad |
|---|---|
| Tablas `public` / `platform` | 27 / 5 |
| Políticas `public` / `storage` | 49 / 5 |
| Índices `public` / `platform` | 126 / 11 |
| Índices por origen | 74 explícitos · 32 PK · 31 UNIQUE |
| Triggers (funciones propias) | 26 |
| Funciones `public` / `private` | 5 / 21 |
| Jobs de cron / colas | 5 / 4 |
| Event trigger | `ensure_rls` (`ddl_command_end`) → `private.rls_auto_enable` |

## Políticas por tabla
| Tabla | Política | Operación | Roles |
|---|---|---|---|
| `public.ai_conversations` | `owner_delete_ai_conversations` | DELETE | authenticated |
| `public.ai_conversations` | `owner_select_ai_conversations` | SELECT | authenticated |
| `public.ai_messages` | `owner_select_ai_messages` | SELECT | authenticated |
| `public.ai_requests` | `admins_select_ai_requests` | SELECT | authenticated |
| `public.audit_logs` | `admins_select_audit_logs` | SELECT | authenticated |
| `public.candidate_analyses` | `members_select_candidate_analyses` | SELECT | authenticated |
| `public.candidate_comparisons` | `members_select_candidate_comparisons` | SELECT | authenticated |
| `public.candidate_document_chunks` | `members_select_candidate_document_chunks` | SELECT | authenticated |
| `public.candidate_documents` | `members_select_candidate_documents` | SELECT | authenticated |
| `public.candidate_skills` | `members_select_candidate_skills` | SELECT | authenticated |
| `public.candidate_stage_events` | `members_select_candidate_stage_events` | SELECT | authenticated |
| `public.candidates` | `admins_or_uploader_delete_candidates` | DELETE | authenticated |
| `public.candidates` | `members_select_candidates` | SELECT | authenticated |
| `public.candidates` | `writers_insert_candidates` | INSERT | authenticated |
| `public.candidates` | `writers_update_candidates` | UPDATE | authenticated |
| `public.comparison_advantages` | `members_select_comparison_advantages` | SELECT | authenticated |
| `public.email_events` | `members_select_email_events` | SELECT | authenticated |
| `public.email_messages` | `members_select_email_messages` | SELECT | authenticated |
| `public.email_templates` | `admins_delete_email_templates` | DELETE | authenticated |
| `public.email_templates` | `admins_insert_email_templates` | INSERT | authenticated |
| `public.email_templates` | `admins_update_email_templates` | UPDATE | authenticated |
| `public.email_templates` | `members_select_email_templates` | SELECT | authenticated |
| `public.interviews` | `admins_delete_interviews` | DELETE | authenticated |
| `public.interviews` | `members_select_interviews` | SELECT | authenticated |
| `public.interviews` | `writers_insert_interviews` | INSERT | authenticated |
| `public.interviews` | `writers_update_interviews` | UPDATE | authenticated |
| `public.plan_entitlements` | `public_select_plan_entitlements` | SELECT | anon, authenticated |
| `public.plans` | `public_select_plans` | SELECT | anon, authenticated |
| `public.profiles` | `auth_admin_select_profiles` | SELECT | supabase_auth_admin |
| `public.profiles` | `self_or_team_select_profiles` | SELECT | authenticated |
| `public.profiles` | `self_update_profiles` | UPDATE | authenticated |
| `public.skills` | `members_select_skills` | SELECT | authenticated |
| `public.subscriptions` | `members_select_subscriptions` | SELECT | authenticated |
| `public.tenant_branding` | `admins_update_tenant_branding` | UPDATE | authenticated |
| `public.tenant_branding` | `members_select_tenant_branding` | SELECT | authenticated |
| `public.tenant_invitations` | `admins_delete_tenant_invitations` | DELETE | authenticated |
| `public.tenant_invitations` | `admins_insert_tenant_invitations` | INSERT | authenticated |
| `public.tenant_invitations` | `members_select_tenant_invitations` | SELECT | authenticated |
| `public.tenant_memberships` | `admins_delete_tenant_memberships` | DELETE | authenticated |
| `public.tenant_memberships` | `admins_update_tenant_memberships` | UPDATE | authenticated |
| `public.tenant_memberships` | `auth_admin_select_tenant_memberships` | SELECT | supabase_auth_admin |
| `public.tenant_memberships` | `members_select_tenant_memberships` | SELECT | authenticated |
| `public.tenant_memberships` | `self_delete_tenant_memberships` | DELETE | authenticated |
| `public.tenant_settings` | `admins_update_tenant_settings` | UPDATE | authenticated |
| `public.tenant_settings` | `members_select_tenant_settings` | SELECT | authenticated |
| `public.tenants` | `admins_update_tenants` | UPDATE | authenticated |
| `public.tenants` | `auth_admin_select_tenants` | SELECT | supabase_auth_admin |
| `public.tenants` | `members_select_tenants` | SELECT | authenticated |
| `public.usage_counters` | `members_select_usage_counters` | SELECT | authenticated |
| `storage.objects` | `cvs_members_read` | SELECT | authenticated |
| `storage.objects` | `tenant_assets_admin_delete` | DELETE | authenticated |
| `storage.objects` | `tenant_assets_admin_insert` | INSERT | authenticated |
| `storage.objects` | `tenant_assets_admin_select` | SELECT | authenticated |
| `storage.objects` | `tenant_assets_admin_update` | UPDATE | authenticated |

## Triggers
| Tabla | Trigger | Momento | Función |
|---|---|---|---|
| `auth.users` | `on_auth_user_created` | AFTER INSERT | `private.handle_new_user` |
| `public.ai_messages` | `touch_conversation` | AFTER INSERT | `private.touch_conversation` |
| `public.candidate_analyses` | `demote_previous_analysis` | BEFORE INSERT | `private.demote_previous_analysis` |
| `public.candidate_documents` | `enqueue_document_storage_cleanup` | AFTER DELETE | `private.enqueue_document_storage_cleanup` |
| `public.candidates` | `audit_candidates_delete` | AFTER DELETE | `private.audit_row` |
| `public.candidates` | `candidate_set_expires_at` | BEFORE INSERT | `private.candidate_set_expires_at` |
| `public.candidates` | `candidate_touch_stage` | BEFORE UPDATE | `private.candidate_touch_stage` |
| `public.candidates` | `enqueue_candidate_vector_delete` | AFTER DELETE | `private.enqueue_candidate_vector_delete` |
| `public.candidates` | `log_candidate_stage_change` | AFTER INSERT OR UPDATE | `private.log_candidate_stage_change` |
| `public.candidates` | `set_updated_at` | BEFORE UPDATE | `extensions.moddatetime` |
| `public.email_messages` | `check_email_template_tenant` | BEFORE INSERT OR UPDATE | `private.check_email_template_tenant` |
| `public.email_templates` | `set_email_template_updated_by` | BEFORE INSERT OR UPDATE | `private.set_email_template_updated_by` |
| `public.email_templates` | `set_updated_at` | BEFORE UPDATE | `extensions.moddatetime` |
| `public.interviews` | `set_updated_at` | BEFORE UPDATE | `extensions.moddatetime` |
| `public.profiles` | `set_updated_at` | BEFORE UPDATE | `extensions.moddatetime` |
| `public.subscriptions` | `audit_subscriptions` | AFTER INSERT OR UPDATE OR DELETE | `private.audit_row` |
| `public.subscriptions` | `set_updated_at` | BEFORE UPDATE | `extensions.moddatetime` |
| `public.tenant_branding` | `set_updated_at` | BEFORE UPDATE | `extensions.moddatetime` |
| `public.tenant_memberships` | `audit_tenant_memberships` | AFTER INSERT OR UPDATE OR DELETE | `private.audit_row` |
| `public.tenant_memberships` | `guard_last_owner` | BEFORE UPDATE OR DELETE | `private.guard_last_owner` |
| `public.tenant_settings` | `audit_tenant_settings` | AFTER UPDATE | `private.audit_row` |
| `public.tenant_settings` | `set_updated_at` | BEFORE UPDATE | `extensions.moddatetime` |
| `public.tenants` | `enqueue_tenant_namespace_delete` | AFTER DELETE | `private.enqueue_tenant_namespace_delete` |
| `public.tenants` | `set_updated_at` | BEFORE UPDATE | `extensions.moddatetime` |
| `public.tenants` | `validate_tenant_subdomain` | BEFORE INSERT OR UPDATE | `private.validate_tenant_subdomain` |
| `public.usage_counters` | `set_updated_at` | BEFORE UPDATE | `extensions.moddatetime` |

## Funciones
| Función | `security definer` | EXECUTE |
|---|---|---|
| `private.audit_row()` | sí | — |
| `private.candidate_set_expires_at()` | sí | — |
| `private.candidate_touch_stage()` | no | — |
| `private.check_email_template_tenant()` | sí | — |
| `private.consume_quota(p_tenant_id uuid, p_metric quota_metric, p_amount integer)` | sí | service_role |
| `private.demote_previous_analysis()` | sí | — |
| `private.enqueue_candidate_vector_delete()` | sí | — |
| `private.enqueue_document_storage_cleanup()` | sí | — |
| `private.enqueue_tenant_namespace_delete()` | sí | — |
| `private.generate_personal_subdomain(p_user_id uuid)` | no | — |
| `private.guard_last_owner()` | sí | — |
| `private.handle_new_user()` | sí | — |
| `private.log_candidate_stage_change()` | sí | — |
| `private.purge_pending_tenants()` | sí | service_role |
| `private.rls_auto_enable()` | sí | — |
| `private.set_email_template_updated_by()` | sí | — |
| `private.tenant_plan_id(p_tenant_id uuid)` | sí | service_role |
| `private.touch_conversation()` | sí | — |
| `private.user_tenant_ids()` | sí | authenticated, service_role |
| `private.user_tenant_ids_with_role(p_roles tenant_role[])` | sí | authenticated, service_role |
| `private.validate_tenant_subdomain()` | sí | — |
| `public.accept_invitation(p_token text)` | sí | authenticated, service_role |
| `public.consume_quota(p_tenant_id uuid, p_metric quota_metric, p_amount integer)` | sí | service_role |
| `public.create_organization_tenant(p_name text, p_subdomain text, p_ai_niche text, p_primary_color text, p_accent_color text, p_secondary_color text)` | sí | authenticated, service_role |
| `public.custom_access_token_hook(event jsonb)` | no | service_role |
| `public.get_tenant_branding(p_subdomain text)` | sí | anon, authenticated, service_role |

> `—` = sin EXECUTE para roles de la API: solo la usan triggers o `postgres`.

## Índices explícitos
Sin contar los que crean las restricciones PK y UNIQUE.

| Tabla | Índice | Definición |
|---|---|---|
| `platform.billing_webhook_events` | `billing_webhook_events_tenant_idx` | `btree (tenant_id) WHERE (tenant_id IS NOT NULL)` |
| `platform.prompt_templates` | `prompt_templates_active_uidx` | `UNIQUE · btree (feature) WHERE is_active` |
| `platform.vector_indexes` | `vector_indexes_single_active_uidx` | `UNIQUE · btree (provider) WHERE (status = 'active'::text)` |
| `public.ai_conversations` | `ai_conversations_assistant_uidx` | `UNIQUE · btree (tenant_id, user_id) WHERE (kind = 'dashboard_assistant'::conversation_kind)` |
| `public.ai_conversations` | `ai_conversations_candidate_idx` | `btree (tenant_id, candidate_id) WHERE (candidate_id IS NOT NULL)` |
| `public.ai_conversations` | `ai_conversations_owner_idx` | `btree (tenant_id, user_id, kind)` |
| `public.ai_conversations` | `ai_conversations_twin_uidx` | `UNIQUE · btree (tenant_id, user_id, candidate_id) WHERE (kind = 'digital_twin'::conversation_kind)` |
| `public.ai_conversations` | `ai_conversations_user_idx` | `btree (user_id)` |
| `public.ai_messages` | `ai_messages_ai_request_idx` | `btree (tenant_id, ai_request_id) WHERE (ai_request_id IS NOT NULL)` |
| `public.ai_messages` | `ai_messages_conversation_idx` | `btree (tenant_id, conversation_id, id)` |
| `public.ai_requests` | `ai_requests_candidate_idx` | `btree (tenant_id, candidate_id) WHERE (candidate_id IS NOT NULL)` |
| `public.ai_requests` | `ai_requests_conversation_idx` | `btree (tenant_id, conversation_id) WHERE (conversation_id IS NOT NULL)` |
| `public.ai_requests` | `ai_requests_created_brin_idx` | `brin (created_at)` |
| `public.ai_requests` | `ai_requests_prompt_template_idx` | `btree (prompt_template_id) WHERE (prompt_template_id IS NOT NULL)` |
| `public.ai_requests` | `ai_requests_tenant_created_idx` | `btree (tenant_id, created_at DESC)` |
| `public.ai_requests` | `ai_requests_tenant_feature_idx` | `btree (tenant_id, feature, created_at DESC)` |
| `public.ai_requests` | `ai_requests_user_idx` | `btree (user_id) WHERE (user_id IS NOT NULL)` |
| `public.audit_logs` | `audit_logs_actor_idx` | `btree (actor_user_id) WHERE (actor_user_id IS NOT NULL)` |
| `public.audit_logs` | `audit_logs_tenant_created_idx` | `btree (tenant_id, created_at DESC)` |
| `public.candidate_analyses` | `candidate_analyses_ai_request_idx` | `btree (tenant_id, ai_request_id) WHERE (ai_request_id IS NOT NULL)` |
| `public.candidate_analyses` | `candidate_analyses_candidate_idx` | `btree (tenant_id, candidate_id)` |
| `public.candidate_analyses` | `candidate_analyses_current_uidx` | `UNIQUE · btree (candidate_id) WHERE is_current` |
| `public.candidate_analyses` | `candidate_analyses_document_idx` | `btree (tenant_id, document_id) WHERE (document_id IS NOT NULL)` |
| `public.candidate_analyses` | `candidate_analyses_prompt_template_idx` | `btree (prompt_template_id)` |
| `public.candidate_analyses` | `candidate_analyses_role_family_idx` | `btree (tenant_id, role_family) WHERE is_current` |
| `public.candidate_analyses` | `candidate_analyses_tenant_score_idx` | `btree (tenant_id, score DESC) WHERE is_current` |
| `public.candidate_comparisons` | `comparisons_ai_request_idx` | `btree (tenant_id, ai_request_id) WHERE (ai_request_id IS NOT NULL)` |
| `public.candidate_comparisons` | `comparisons_analysis_a_idx` | `btree (tenant_id, analysis_a_id, candidate_a_id)` |
| `public.candidate_comparisons` | `comparisons_analysis_b_idx` | `btree (tenant_id, analysis_b_id, candidate_b_id)` |
| `public.candidate_comparisons` | `comparisons_candidate_a_idx` | `btree (tenant_id, candidate_a_id)` |
| `public.candidate_comparisons` | `comparisons_candidate_b_idx` | `btree (tenant_id, candidate_b_id)` |
| `public.candidate_comparisons` | `comparisons_prompt_template_idx` | `btree (prompt_template_id)` |
| `public.candidate_comparisons` | `comparisons_requested_by_idx` | `btree (requested_by) WHERE (requested_by IS NOT NULL)` |
| `public.candidate_comparisons` | `comparisons_tenant_created_idx` | `btree (tenant_id, created_at DESC)` |
| `public.candidate_document_chunks` | `chunks_document_idx` | `btree (tenant_id, document_id, candidate_id)` |
| `public.candidate_document_chunks` | `chunks_pending_sync_idx` | `btree (sync_status) WHERE (sync_status <> 'synced'::sync_status)` |
| `public.candidate_document_chunks` | `chunks_vector_index_idx` | `btree (vector_index_id)` |
| `public.candidate_documents` | `candidate_documents_candidate_idx` | `btree (tenant_id, candidate_id)` |
| `public.candidate_documents` | `candidate_documents_uploaded_by_idx` | `btree (uploaded_by) WHERE (uploaded_by IS NOT NULL)` |
| `public.candidate_skills` | `candidate_skills_analysis_idx` | `btree (tenant_id, analysis_id, candidate_id)` |
| `public.candidate_skills` | `candidate_skills_candidate_idx` | `btree (tenant_id, candidate_id)` |
| `public.candidate_skills` | `candidate_skills_skill_idx` | `btree (tenant_id, skill_id)` |
| `public.candidate_stage_events` | `stage_events_actor_idx` | `btree (actor_user_id) WHERE (actor_user_id IS NOT NULL)` |
| `public.candidate_stage_events` | `stage_events_candidate_idx` | `btree (tenant_id, candidate_id, created_at DESC)` |
| `public.candidate_stage_events` | `stage_events_email_message_idx` | `btree (tenant_id, email_message_id) WHERE (email_message_id IS NOT NULL)` |
| `public.candidates` | `candidates_expires_at_idx` | `btree (expires_at) WHERE (expires_at IS NOT NULL)` |
| `public.candidates` | `candidates_full_name_trgm_idx` | `gin (full_name gin_trgm_ops)` |
| `public.candidates` | `candidates_tenant_created_idx` | `btree (tenant_id, created_at DESC)` |
| `public.candidates` | `candidates_tenant_stage_idx` | `btree (tenant_id, pipeline_stage)` |
| `public.candidates` | `candidates_uploaded_by_idx` | `btree (uploaded_by) WHERE (uploaded_by IS NOT NULL)` |
| `public.comparison_advantages` | `comparison_advantages_comparison_idx` | `btree (tenant_id, comparison_id)` |
| `public.email_events` | `email_events_message_idx` | `btree (tenant_id, email_message_id)` |
| `public.email_messages` | `email_messages_candidate_idx` | `btree (tenant_id, candidate_id) WHERE (candidate_id IS NOT NULL)` |
| `public.email_messages` | `email_messages_interview_idx` | `btree (tenant_id, interview_id) WHERE (interview_id IS NOT NULL)` |
| `public.email_messages` | `email_messages_outbox_idx` | `btree (status, queued_at) WHERE (status = ANY (ARRAY['queued'::email_status, 'sending'::email_status]))` |
| `public.email_messages` | `email_messages_sent_by_idx` | `btree (sent_by) WHERE (sent_by IS NOT NULL)` |
| `public.email_messages` | `email_messages_template_idx` | `btree (template_id) WHERE (template_id IS NOT NULL)` |
| `public.email_messages` | `email_messages_tenant_created_idx` | `btree (tenant_id, created_at DESC)` |
| `public.email_templates` | `email_templates_updated_by_idx` | `btree (updated_by) WHERE (updated_by IS NOT NULL)` |
| `public.interviews` | `interviews_candidate_idx` | `btree (tenant_id, candidate_id)` |
| `public.interviews` | `interviews_interviewer_idx` | `btree (interviewer_user_id) WHERE (interviewer_user_id IS NOT NULL)` |
| `public.interviews` | `interviews_scheduled_by_idx` | `btree (scheduled_by) WHERE (scheduled_by IS NOT NULL)` |
| `public.interviews` | `interviews_scheduled_idx` | `btree (tenant_id, scheduled_at) WHERE (scheduled_at IS NOT NULL)` |
| `public.interviews` | `interviews_twin_conversation_idx` | `btree (tenant_id, twin_conversation_id) WHERE (twin_conversation_id IS NOT NULL)` |
| `public.profiles` | `profiles_last_active_tenant_idx` | `btree (last_active_tenant_id)` |
| `public.subscriptions` | `subscriptions_one_live_per_tenant_uidx` | `UNIQUE · btree (tenant_id) WHERE (status = ANY (ARRAY['on_trial'::subscription_status, 'active'::subscription_status, 'past_due'::subscription_status, 'paused'::subscription_status]))` |
| `public.subscriptions` | `subscriptions_plan_idx` | `btree (plan_id)` |
| `public.subscriptions` | `subscriptions_tenant_idx` | `btree (tenant_id)` |
| `public.tenant_invitations` | `tenant_invitations_invited_by_idx` | `btree (invited_by) WHERE (invited_by IS NOT NULL)` |
| `public.tenant_invitations` | `tenant_invitations_pending_uidx` | `UNIQUE · btree (tenant_id, email) WHERE (accepted_at IS NULL)` |
| `public.tenant_invitations` | `tenant_invitations_tenant_idx` | `btree (tenant_id)` |
| `public.tenant_memberships` | `tenant_memberships_invited_by_idx` | `btree (invited_by) WHERE (invited_by IS NOT NULL)` |
| `public.tenant_memberships` | `tenant_memberships_user_idx` | `btree (user_id) INCLUDE (tenant_id, role, status)` |
| `public.tenants` | `tenants_created_by_idx` | `btree (created_by)` |

## Cron y colas
| Job de cron | Horario (UTC) |
|---|---|
| `ai_requests_retention` | `0 5 * * 0` |
| `invitations_expire` | `30 3 * * *` |
| `retention_expire_candidates` | `0 3 * * *` |
| `tenant_purge` | `0 6 * * *` |
| `vector_reconcile` | `0 4 * * *` |

Colas pgmq: `ai_scoring` · `email_outbox` · `storage_cleanup` · `vector_sync`

## Cómo regenerarla
Consultas de solo lectura contra la base local (`psql "$DB_URL"`):

**Políticas**
```sql
select schemaname||'.'||tablename, policyname, cmd, array_to_string(roles, ', ')
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;
```

**Triggers**
```sql
select n.nspname||'.'||c.relname, t.tgname,
       case when t.tgtype & 2 = 2 then 'BEFORE' else 'AFTER' end || ' ' ||
       concat_ws(' OR ', case when t.tgtype & 4 = 4 then 'INSERT' end,
                         case when t.tgtype & 16 = 16 then 'UPDATE' end,
                         case when t.tgtype & 8 = 8 then 'DELETE' end),
       pn.nspname||'.'||p.proname
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
join pg_proc p on p.oid = t.tgfoid
join pg_namespace pn on pn.oid = p.pronamespace
where not t.tgisinternal and pn.nspname in ('public', 'private', 'extensions')
order by 1, 2;
```

**Funciones**
```sql
select n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
       case when p.prosecdef then 'sí' else 'no' end,
       coalesce(nullif(concat_ws(', ',
         case when has_function_privilege('anon', p.oid, 'execute') then 'anon' end,
         case when has_function_privilege('authenticated', p.oid, 'execute') then 'authenticated' end,
         case when has_function_privilege('service_role', p.oid, 'execute') then 'service_role' end), ''), '—')
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'private')
order by 1;
```

**Índices**
```sql
select i.schemaname||'.'||i.tablename, i.indexname, i.indexdef
from pg_indexes i
where i.schemaname in ('public', 'platform')
  and not exists (select 1 from pg_constraint c where c.conname = i.indexname)
order by 1, 2;
```
