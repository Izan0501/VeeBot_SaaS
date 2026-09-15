---
tipo: git
dominio: migracion
estado: verificado-local
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, migraciones, sql, supabase]
---

# 🧾 Migraciones SQL (`supabase/migrations/`)

> Se aplican en orden de nombre. Cada migración implementa las notas indicadas; si difieren, manda la nota ([[Protocolo_Agente]]).
> **Estado:** todas aplicadas con `supabase db reset` y verificadas en local el 2026-09-15 ([[Checklist_Verificacion]]).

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
| T1 | `supabase/tests/database/001_rls_cross_tenant.test.sql` | 37 aserciones: matriz cross-tenant, chats privados, solo backend, anon, revocación | ✅ 37/37 |
| T2 | `supabase/tests/database/002_integrity_quota_queues.test.sql` | 30 aserciones: FKs compuestas, CHECKs, cuota, guard, pipeline, colas, auditoría, RESTRICT, RLS al 100 % | ✅ 30/30 |

**Leyenda:** ⏳ pendiente · ✍️ escrita · ✅ aplicada y verificada en local.

> [!warning] Antes de hacer merge a `dev`
> Mientras la rama no se haya mergeado ni aplicado en un entorno compartido, se pueden editar migraciones existentes (fue el caso de R26). **Después del merge**, todo cambio va en una migración nueva.

## Cómo verificar
```bash
orb start                       # OrbStack (Docker) se detiene solo
supabase start -x edge-runtime,logflare,vector,imgproxy,studio,postgres-meta,realtime,mailpit,supavisor
supabase db reset               # aplica las 15 migraciones + seed.sql
supabase test db                # pgTAP 001 y 002
supabase db lint
supabase stop                   # al terminar
```
