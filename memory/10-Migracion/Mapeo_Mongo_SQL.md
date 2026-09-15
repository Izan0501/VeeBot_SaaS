---
tipo: migracion
dominio: migracion
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, migracion, mapeo, mongodb]
---

# 🔀 Mapeo MongoDB → PostgreSQL

## Colecciones → tablas
| Mongo | Destino |
|---|---|
| [[Mongo_tenants]] | [[Tabla_Tenants]] + [[Tabla_Tenant_Branding]] + `tenant_settings.ai_niche` + [[Tabla_Subscriptions]] (si hay plan pago) |
| [[Mongo_users]] | `auth.users` (`createUser` con `password_hash`) + [[Tabla_Profiles]] + [[Tabla_Tenant_Memberships]] + [[Tabla_Tenant_Settings]] + [[Tabla_Plantillas_Email]] + branding del tenant personal + `subscriptions.provider_customer_id` |
| [[Mongo_candidates]] | [[Tabla_Candidatos]] + [[Tabla_Candidate_Documents]] + [[Tabla_Candidate_Analyses]] (si hay score o estado de IA; prompt `cv_scoring` v1 legacy) + [[Tabla_Skills]] / [[Tabla_Candidate_Skills]] + [[Tabla_Candidate_Stage_Events]] (automático) |
| [[Mongo_chats]] | [[Tabla_AI_Conversations]] (`dashboard_assistant`) + [[Tabla_AI_Messages]] |
| [[Mongo_twins_chat]] | [[Tabla_AI_Conversations]] (`digital_twin`) + [[Tabla_AI_Messages]] |
| [[Mongo_user_usage]] | [[Tabla_Usage_Counters]] (`period_start = 1970-01-01`) |
| Pinecone (namespace por `user_id`) | **Re-indexado completo**; los namespaces viejos se borran después de validar |

## Roles → plan + membresía
| `users.role` | Tenant | `tenant_role` | Plan |
|---|---|---|---|
| Free | personal (nuevo) | owner | starter |
| Premium / Agency / Agency Pro | el suyo o uno personal nuevo | owner | agency (conciliar con Lemon) |
| tenant_admin | `users.tenant_id` | owner | según `tenants.subscription` |
| Admin / admin | `users.tenant_id` | admin | — |
| Reclutador | `users.tenant_id` | recruiter | — |

## `status` → estado descompuesto ([[ADR_07_Estado_Descompuesto]])
| `candidates.status` | processing_status | fit_tier | pipeline_stage |
|---|---|---|---|
| pending_analysis / Pendiente | extracted (o extraction_failed si no hay texto) | — (sin análisis) | new |
| Alto Potencial | extracted | high | new |
| Medio Potencial | extracted | medium | new |
| Bajo Potencial | extracted | low | new |
| Rechazado Automático | extracted | low (`auto_rejected`) | auto_rejected |
| Entrevista | extracted | según score | interview |
| Rechazado | extracted | según score | rejected |

Ver [[ETL_Runbook]]
