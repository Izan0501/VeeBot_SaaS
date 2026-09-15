---
tipo: modelo
dominio: modelo-datos
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, fk, cascadas, integridad]
---

# 🔗 Relaciones y reglas en cascada

## Claves foráneas
| Padre | Hijo · clave | ON DELETE | Motivo |
|---|---|---|---|
| tenants | branding, settings, memberships, invitations, candidates, skills, usage_counters, email_templates, email_messages, ai_requests, ai_conversations, audit_logs · `tenant_id` | CASCADE | La purga del tenant elimina sus datos operativos |
| tenants | [[Tabla_Subscriptions]] · `tenant_id` | **RESTRICT** | "Cancela tu suscripción primero" |
| auth.users | [[Tabla_Profiles]] · `id`, [[Tabla_Tenant_Memberships]] · `user_id`, [[Tabla_AI_Conversations]] · `user_id` | CASCADE | Datos personales y chats privados |
| auth.users | `tenants.created_by`, `candidates.uploaded_by`, `candidate_documents.uploaded_by`, `ai_requests.user_id`, `email_messages.sent_by`, `candidate_comparisons.requested_by`, `interviews.interviewer_user_id` / `scheduled_by`, `stage_events.actor_user_id`, `audit_logs.actor_user_id`, `invitations.invited_by`, `email_templates.updated_by` | SET NULL | El histórico del tenant se conserva |
| candidates | documents, analyses, candidate_skills, comparisons (A y B), conversaciones twin, interviews, stage_events · `(tenant_id, candidate_id)` | CASCADE | Derecho al olvido |
| candidates | email_messages, ai_requests · `(tenant_id, candidate_id)` | SET NULL (candidate_id) | Se conserva el log desvinculado |
| candidate_documents | chunks · `(tenant_id, document_id, candidate_id)` | CASCADE | FK triple: el chunk pertenece al candidato del documento |
| candidate_documents | analyses · `(tenant_id, document_id, candidate_id)` | SET NULL (document_id) | — |
| candidate_analyses | candidate_skills y comparisons (analysis_a/b) · `(tenant_id, analysis_id, candidate_id)` | CASCADE | Invalida la caché de Versus |
| candidate_comparisons | comparison_advantages · `(tenant_id, comparison_id)` | CASCADE | — |
| ai_conversations | ai_messages · `(tenant_id, conversation_id)` | CASCADE | "Borrar memoria" |
| ai_conversations | ai_requests.conversation_id, interviews.twin_conversation_id | SET NULL (col) | — |
| ai_requests | analyses, comparisons, messages · `(tenant_id, ai_request_id)` | SET NULL (ai_request_id) | Los logs tienen retención propia |
| email_templates | email_messages · `template_id` (FK simple) | SET NULL | El mensaje guarda un snapshot renderizado |
| email_messages | email_events · `(tenant_id, email_message_id)` | CASCADE | — |
| email_messages | stage_events · `(tenant_id, email_message_id)` | SET NULL (email_message_id) | — |
| interviews | email_messages · `(tenant_id, interview_id)` | SET NULL (interview_id) | — |
| plans | plan_entitlements / subscriptions | CASCADE / RESTRICT | — |
| platform.vector_indexes | chunks · `vector_index_id` | RESTRICT | No se borra un índice con vectores |
| platform.prompt_templates | analyses / comparisons | RESTRICT | Trazabilidad del prompt |

## Triggers de integridad (🔁 refinamientos de implementación)
| Trigger | Tabla | Regla |
|---|---|---|
| `guard_last_owner` (R5) | [[Tabla_Tenant_Memberships]] | Impide borrar o degradar al último owner activo, **salvo** que el tenant se esté borrando (cascada) |
| `check_email_template_tenant` (R25) | [[Tabla_Email_Messages]] | La plantilla debe ser del sistema o del mismo tenant (la FK simple no lo garantiza) |
| `validate_tenant_subdomain` | [[Tabla_Tenants]] | Normaliza y rechaza subdominios reservados ([[Tabla_Reserved_Subdomains]]) |
| `demote_previous_analysis` (R21) | [[Tabla_Candidate_Analyses]] | Un solo análisis `is_current` por candidato |

## Flujos de borrado
1. **Candidato:** cascadas y luego trigger → cola `vector_sync` (`delete_prefix`) + `storage_cleanup` por documento ([[Colas_pgmq]]).
2. **Cuenta de usuario:** el backend purga los tenants donde el usuario es **único owner** (si hay suscripción vigente, se rechaza) y después borra `auth.users` ([[Backend_Endpoints]]).
3. **Tenant:** `status = pending_deletion` + `deleted_at` → job `tenant_purge` a los 30 días → `delete_namespace` en Pinecone ([[Cron_y_Retencion]]).
