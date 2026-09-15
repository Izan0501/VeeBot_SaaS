---
tipo: operacion
dominio: operacion
estado: aprobado
migracion: 20260914121300_queues_cron.sql
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, pg_cron, retencion, gdpr]
---

# ⏰ Cron y retención (pg_cron)

| Job | Horario (UTC) | Acción |
|---|---|---|
| `retention_expire_candidates` | `0 3 * * *` | `delete from public.candidates where expires_at < now()`: las cascadas limpian el resto y los triggers encolan Pinecone y Storage |
| `vector_reconcile` | `0 4 * * *` | `pgmq.send('vector_sync', {op: reconcile, tenant_id})` por cada tenant activo |
| `ai_requests_retention` | `0 5 * * 0` | Borra `ai_requests` de más de 180 días; los artefactos quedan con `ai_request_id = null` |
| `invitations_expire` | `30 3 * * *` | Borra invitaciones sin aceptar vencidas hace más de 7 días |
| `tenant_purge` | `0 6 * * *` | Tenants en `pending_deletion` con `deleted_at` de hace más de 30 días y sin suscripción vigente: borra sus suscripciones terminadas y luego el tenant (el trigger encola `delete_namespace`) |

## Cálculo de `expires_at` (trigger `candidate_set_expires_at`)
`created_at + coalesce(tenant_settings.data_retention_days, plans.data_retention_days del plan vigente)`. Si ambos son null, no expira: el plan agency tiene retención ilimitada (🔁 R11).

Reemplaza APScheduler `cleanup_expired_candidates` ([[H12_Retencion_Incompleta]]) · Ver [[Colas_pgmq]] · [[Tabla_Tenant_Settings]] · [[Tabla_Plans]]
