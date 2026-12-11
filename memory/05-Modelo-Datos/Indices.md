---
tipo: modelo
dominio: modelo-datos
estado: verificado-local
migracion: 20260914120800_indexes_views.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, indices, rendimiento]
---

# ⚡ Índices

> Regla: índice en **cada FK** que no sea prefijo de otra clave y en **cada columna usada por RLS** ([[RLS_Patrones]]).

| Tabla | Índices (además de PK y UNIQUE) | Uso |
|---|---|---|
| [[Tabla_Tenants]] | `(created_by)` | FK |
| [[Tabla_Profiles]] | `(last_active_tenant_id)` | FK |
| [[Tabla_Tenant_Memberships]] | `(user_id) include (tenant_id, role, status)` | Helpers RLS, hook y FK |
| [[Tabla_Tenant_Invitations]] | `(tenant_id)`; U parcial `(tenant_id, email) where accepted_at is null` | FK, invitación única |
| [[Tabla_Subscriptions]] | `(tenant_id)`, `(plan_id)`; U parcial `(tenant_id)` si está vigente | Plan del tenant |
| [[Tabla_Candidatos]] | `(tenant_id, created_at desc)`, `(tenant_id, pipeline_stage)`, GIN `(full_name gin_trgm_ops)`, `(expires_at) where expires_at is not null`, `(uploaded_by)` | Dashboard, búsqueda, retención |
| [[Tabla_Candidate_Documents]] | `(tenant_id, candidate_id)`, `(uploaded_by)` | FK |
| [[Tabla_Candidate_Document_Chunks]] | `(tenant_id, document_id, candidate_id)`, `(sync_status) where sync_status <> 'synced'`, `(vector_index_id)` | Cascada y worker |
| [[Tabla_Candidate_Stage_Events]] | `(tenant_id, candidate_id, created_at desc)`, `(tenant_id, email_message_id) where not null` | Historial |
| [[Tabla_AI_Requests]] | `(tenant_id, created_at desc)`, `(tenant_id, feature, created_at desc)`, BRIN `(created_at)`, `(tenant_id, candidate_id)` / `(tenant_id, conversation_id)` / `(user_id)` parciales | Costos y retención |
| [[Tabla_AI_Conversations]] | `(tenant_id, user_id, kind)`, `(tenant_id, candidate_id) where not null`, `(user_id)`; U parciales por tipo | Hidratación |
| [[Tabla_AI_Messages]] | `(tenant_id, conversation_id, id)`, `(tenant_id, ai_request_id) where not null` | Orden por `id` |
| [[Tabla_Candidate_Analyses]] | U parcial `(candidate_id) where is_current`; `(tenant_id, score desc) where is_current`; `(tenant_id, role_family) where is_current`; `(tenant_id, candidate_id)`; `(tenant_id, document_id)` / `(tenant_id, ai_request_id)` parciales; `(prompt_template_id)` | Orden por score, Analytics |
| [[Tabla_Candidate_Skills]] | `(tenant_id, skill_id)`, `(tenant_id, candidate_id)`, `(tenant_id, analysis_id, candidate_id)` | Top skills |
| [[Tabla_Versus_AI]] | `(tenant_id, created_at desc)`, `(tenant_id, candidate_a_id)`, `(tenant_id, candidate_b_id)`, `(tenant_id, analysis_b_id, candidate_b_id)`, `(tenant_id, ai_request_id)` parcial, `(requested_by)`, `(prompt_template_id)` | Historial y caché |
| [[Tabla_Comparison_Advantages]] | `(tenant_id, comparison_id)` | FK |
| [[Tabla_Entrevistas]] | `(tenant_id, candidate_id)`, `(tenant_id, scheduled_at) where not null`, `(tenant_id, twin_conversation_id)` parcial, `(interviewer_user_id)`, `(scheduled_by)` | Agenda |
| [[Tabla_Plantillas_Email]] | `(updated_by)` | FK |
| [[Tabla_Email_Messages]] | `(tenant_id, created_at desc)`, `(status, queued_at) where status in ('queued','sending')`, `(tenant_id, candidate_id)` / `(tenant_id, interview_id)` / `(template_id)` parciales, `(sent_by)` | Outbox |
| [[Tabla_Email_Events]] | `(tenant_id, email_message_id)` | FK |
| [[Tabla_Audit_Logs]] | `(tenant_id, created_at desc)`, `(actor_user_id)` | Auditoría |
| [[Tabla_Billing_Webhook_Events]] | `(tenant_id) where not null` | Soporte |
