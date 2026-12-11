---
tipo: operacion
dominio: operacion
estado: verificado-local
migracion: 20260914121300_queues_cron.sql · 20260915120000_review_hardening.sql
rama: fix/db-review-hardening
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

> [!important] `DELETE /auth/me` purga en el acto, con el mismo orden
> Cuando el usuario es único owner y no hay suscripción vigente, el backend borra **las suscripciones terminadas y después el tenant**, igual que `purge_pending_tenants`, y recién entonces el usuario en Auth ([[Contrato_API_Compat]]). Los dos pasos son obligatorios: la FK de `subscriptions` es `ON DELETE RESTRICT` y `guard_last_owner` no deja que se vaya el último owner de un tenant vivo.
>
> `pending_deletion` queda para el camino diferido (suspensión o baja administrativa de una organización), que es lo que recoge este cron.

## Cálculo de `expires_at` (trigger `candidate_set_expires_at`)
La retención efectiva usa el **plan vigente como tope** (🔁 R11, R28):

| Plan | `tenant_settings.data_retention_days` | Días de retención |
|---|---|---|
| Con límite (starter: 25) | null | 25, los del plan |
| Con límite (starter: 25) | 3650 | 25: el tenant **no** puede ampliar la retención de su plan |
| Con límite (starter: 25) | 5 | 5: el tenant sí puede acortarla |
| Ilimitado (agency: null) | 10 | 10 |
| Ilimitado (agency: null) | null | no expira |

- `expires_at = created_at + días`.
- Si el insert ya trae `expires_at`, se respeta. Solo puede venir del backend o del ETL: `authenticated` no tiene GRANT sobre esa columna ni sobre `created_at` (🔁 R27).
- El cálculo ocurre solo al insertar. Cambiar `data_retention_days` no recalcula los candidatos existentes. Qué pasa al bajar de plan es una decisión pendiente ([[Planes_y_Limites]]).

> 🔁 **R28** corrige R11: antes el valor del tenant pisaba al del plan, y un owner o admin de starter podía extender la retención de 25 días sin pagar.

Reemplaza APScheduler `cleanup_expired_candidates` ([[H12_Retencion_Incompleta]]) · Ver [[Colas_pgmq]] · [[Tabla_Tenant_Settings]] · [[Tabla_Plans]]
