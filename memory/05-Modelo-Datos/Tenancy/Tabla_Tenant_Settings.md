---
tipo: tabla
dominio: tenancy
estado: aprobado
schema: public
migracion: 20260914120200_tenancy.sql
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, tabla, tenancy, configuracion]
---

# Tabla_Tenant_Settings — `public.tenant_settings` (1:1)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| tenant_id | uuid | PK, FK→[[Tabla_Tenants]] CASCADE | — |
| ai_niche | text | NN, default `General / Múltiples Industrias`, CK ≤ 120 | `tenants.ai_niche` |
| min_score_threshold | smallint | NN, default 70, CK 0–100 | `users.settings.min_score` del owner |
| medium_band_width | smallint | NN, default 20, CK 0–100 | constante `threshold - 20` |
| auto_reject_enabled | boolean | NN, default false | `users.settings.auto_reject` |
| data_retention_days | integer | null = usar el del plan; CK > 0 | hoy fijo en 25 |
| default_locale | text | NN, default `es`, CK locale | 🆕 |
| email_from_name | text | CK ≤ 100 | hoy "VeeBot Recruiting" |
| email_reply_to | citext | null | 🆕 |
| updated_at | timestamptz | NN | — |

## Acceso
- SELECT: miembros. UPDATE: owner/admin.
- Trigger de auditoría ([[Tabla_Audit_Logs]]).

## Relacionado
[[ADR_09_Settings_por_Tenant]] · [[Flujo_Scoring]] · [[Cron_y_Retencion]] · [[Flujo_Emails]]
