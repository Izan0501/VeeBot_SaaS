---
tipo: modelo
dominio: modelo-datos
estado: verificado-local
migracion: 20260914120100_enums.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, enums, sql]
---

# 🔤 Enums (`public`)

| Enum | Valores | Se usa en |
|---|---|---|
| `tenant_kind` | personal, organization | [[Tabla_Tenants]] |
| `tenant_status` | active, suspended, pending_deletion | [[Tabla_Tenants]] |
| `tenant_role` | owner, admin, recruiter, viewer | [[Tabla_Tenant_Memberships]], [[Tabla_Tenant_Invitations]] |
| `membership_status` | invited, active, suspended | [[Tabla_Tenant_Memberships]] |
| `processing_status` | uploaded, extracting, extracted, extraction_failed | [[Tabla_Candidate_Documents]] |
| `fit_tier` | high, medium, low | [[Tabla_Candidate_Analyses]] |
| `pipeline_stage` | new, shortlisted, interview, offer, hired, rejected, auto_rejected, archived | [[Tabla_Candidatos]], [[Tabla_Candidate_Stage_Events]] |
| `ai_feature` | cv_scoring, versus, digital_twin, dashboard_assistant, embedding | [[Tabla_AI_Requests]], [[Tabla_Prompt_Templates]] |
| `ai_request_status` | succeeded, failed, rate_limited, blocked, timeout | [[Tabla_AI_Requests]] |
| `conversation_kind` | digital_twin, dashboard_assistant | [[Tabla_AI_Conversations]] |
| `message_role` | user, assistant, system | [[Tabla_AI_Messages]] |
| `sync_status` | pending, synced, failed, pending_delete | [[Tabla_Candidate_Document_Chunks]] |
| `subscription_status` | on_trial, active, paused, past_due, unpaid, cancelled, expired | [[Tabla_Subscriptions]] |
| `email_status` | queued, sending, sent, delivered, bounced, failed, suppressed | [[Tabla_Email_Messages]] |
| `interview_status` | proposed, scheduled, completed, cancelled, no_show | [[Tabla_Entrevistas]] |
| `quota_metric` | cv_uploads, ai_dashboard_queries, twin_messages, comparisons, emails_sent | [[Tabla_Plan_Entitlements]], [[Tabla_Usage_Counters]] |
| `reset_interval` | never, monthly | [[Tabla_Plan_Entitlements]] |

> Los estados de suscripción "vigentes" (on_trial, active, past_due, paused) se usan en el índice parcial de [[Tabla_Subscriptions]] y en `private.tenant_plan_id()` ([[Cuota_Atomica]]).
