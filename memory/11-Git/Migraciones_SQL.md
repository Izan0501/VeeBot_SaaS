---
tipo: git
dominio: migracion
estado: verificado-local
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, migraciones, sql, supabase]
---

# 🧾 Migraciones SQL (`supabase/migrations/`)

> Se aplican en orden de nombre. Cada migración implementa las notas indicadas; si difieren, manda la nota ([[Protocolo_Agente]]).
> **Estado:** las 18 migraciones se aplicaron con `supabase db reset` y se verificaron en local el 2026-09-16, con 77/77 pgTAP y `db lint` sin errores ([[Checklist_Verificacion]]).
> **En la nube (2026-09-17):** las mismas 18 están aplicadas en el proyecto hospedado `veebot-saas` (`uwbjwwrrncpnxideqbmd`), con los **mismos nombres** en `supabase_migrations.schema_migrations`, así que un `db push` futuro no reaplica nada ([[Entorno_Nube]]). Nombres exactos de cada objeto: [[Inventario_Catalogo]].

| # | Archivo | Implementa | Estado |
|---|---|---|---|
| 1 | `20260914120000_extensions_schemas.sql` | Extensiones (`citext`, `pg_trgm`, `moddatetime`, `pgmq`, `pg_cron`), esquemas `private` y `platform`, event trigger `ensure_rls` | ✅ |
| 2 | `20260914120100_enums.sql` | [[Enums]] | ✅ |
| 3 | `20260914120200_tenancy.sql` | [[Tabla_Reserved_Subdomains]], [[Tabla_Tenants]], [[Tabla_Tenant_Branding]], [[Tabla_Tenant_Settings]], [[Tabla_Profiles]], [[Tabla_Tenant_Memberships]], [[Tabla_Tenant_Invitations]] | ✅ |
| 4 | `20260914120300_billing.sql` | [[Tabla_Plans]], [[Tabla_Plan_Entitlements]], [[Tabla_Subscriptions]], [[Tabla_Billing_Webhook_Events]], [[Tabla_Usage_Counters]] | ✅ |
| 5 | `20260914120400_candidates.sql` | [[Tabla_Vector_Indexes]], [[Tabla_Candidatos]], [[Tabla_Candidate_Documents]], [[Tabla_Candidate_Document_Chunks]], [[Tabla_Candidate_Stage_Events]] | ✅ |
| 6 | `20260914120500_ai.sql` | [[Tabla_Prompt_Templates]], [[Tabla_AI_Requests]], [[Tabla_AI_Conversations]], [[Tabla_AI_Messages]], [[Tabla_Candidate_Analyses]], [[Tabla_Skills]], [[Tabla_Candidate_Skills]], [[Tabla_Versus_AI]], [[Tabla_Comparison_Advantages]] | ✅ |
| 7 | `20260914120600_interviews_email.sql` | [[Tabla_Entrevistas]], [[Tabla_Plantillas_Email]], [[Tabla_Email_Messages]], [[Tabla_Email_Events]] | ✅ |
| 8 | `20260914120700_platform_audit.sql` | [[Tabla_Audit_Logs]], [[Tabla_Contact_Submissions]] | ✅ |
| 9 | `20260914120800_indexes_views.sql` | [[Indices]], [[Vista_Candidate_List]] (🔁 R26: joins agrupados) | ✅ |
| 10 | `20260914120900_functions_triggers.sql` | Helpers RLS, [[Cuota_Atomica]], triggers ([[Relaciones_y_Cascadas]]), RPCs ([[Auth_Hook_y_RPCs]]) | ✅ |
| 11 | `20260914121000_rls_policies_grants.sql` | [[RLS_Base_y_Grants]], [[RLS_Matriz]], [[RLS_Patrones]] | ✅ |
| 12 | `20260914121100_auth_hook.sql` | Custom Access Token Hook ([[Auth_Hook_y_RPCs]]), verificado con GoTrue | ✅ |
| 13 | `20260914121200_storage.sql` | [[Storage_Buckets_y_Politicas]] | ✅ |
| 14 | `20260914121300_queues_cron.sql` | [[Colas_pgmq]], [[Cron_y_Retencion]], `private.purge_pending_tenants()` | ✅ |
| 15 | `20260914121400_reference_data.sql` | Datos de producción: plans, entitlements, plantillas del sistema, prompts (`cv_scoring` v1 legacy y v2, versus, twin, asistente), subdominios reservados, vector index | ✅ |
| 16 | `20260915120000_review_hardening.sql` | Revisión post-suspensión, rama `fix/db-review-hardening`: 🔁 R27 GRANT INSERT por columna en `candidates` ([[Tabla_Candidatos]]) · R28 tope de retención del plan ([[Cron_y_Retencion]]) · R29 sin INSERT directo en `tenant_memberships` ([[Tabla_Tenant_Memberships]]) · R30 autoría de plantillas ([[Tabla_Plantillas_Email]]) | ✅ |
| 17 | `20260916200000_ai_multi_provider.sql` | Columna `provider` en [[Tabla_Prompt_Templates]] y versión nueva de los 4 prompts activos: scoring a `gemini-3.5-flash-lite`, conversacional a Groq ([[ADR_15_Proveedor_IA_Multi]]) | ✅ |
| 18 | `20260916210000_groq_model_gpt_oss.sql` | El modelo de Groq de la 17 (`llama-3.3-70b-versatile`) está retirado: v3 de `versus`, `digital_twin` y `dashboard_assistant` con `openai/gpt-oss-120b` ([[ADR_15_Proveedor_IA_Multi]]) | ✅ |
| T1 | `supabase/tests/database/001_rls_cross_tenant.test.sql` | 43 aserciones: matriz cross-tenant, chats privados, solo backend, anon, revocación, columnas de INSERT (R27), altas solo por invitación (R29), autoría de plantillas (R30) | ✅ 43/43 |
| T2 | `supabase/tests/database/002_integrity_quota_queues.test.sql` | 34 aserciones: FKs compuestas, CHECKs, cuota, guard, retención con tope del plan (R28) y `expires_at` explícito del backend (R27), pipeline, colas, auditoría, RESTRICT, RLS al 100 % | ✅ 34/34 |

**Leyenda:** ⏳ pendiente · ✍️ escrita · ✅ aplicada y verificada en local.

> [!warning] Migraciones integradas: no se editan
> - Mientras una rama no está integrada ni aplicada en un entorno compartido, sus migraciones se pueden editar. Así se hizo con R26.
> - Las 15 primeras ya están en `dev` (merge `92fd52d`). Por eso R27–R30 van en la migración 16.
> - Todo cambio posterior va en una migración nueva.

## Cómo verificar
```bash
orb start                       # OrbStack (Docker) se detiene solo
supabase start -x edge-runtime,logflare,vector,imgproxy,studio,postgres-meta,realtime,mailpit,supavisor
supabase db reset               # aplica las 16 migraciones + seed.sql
supabase test db                # pgTAP 001 y 002 (77 aserciones)
supabase db lint
supabase stop                   # al terminar
```
Después de un cambio de esquema se regenera [[Inventario_Catalogo]] con las consultas que figuran en esa nota.
