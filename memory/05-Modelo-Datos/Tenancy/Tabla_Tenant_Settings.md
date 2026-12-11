---
tipo: tabla
dominio: tenancy
estado: verificado-local
schema: public
migracion: 20260914120200_tenancy.sql · 20260915120000_review_hardening.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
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
| data_retention_days | integer | null = la del plan; CK > 0; solo puede **acortar** la retención del plan (🔁 R28) | hoy fijo en 25 |
| default_locale | text | NN, default `es`, CK locale | 🆕 |
| email_from_name | text | CK ≤ 100 | hoy "VeeBot Recruiting" |
| email_reply_to | citext | null | 🆕 |
| updated_at | timestamptz | NN | — |

## Acceso
- SELECT: miembros. UPDATE: owner/admin.
- Aunque un owner o admin guarde una retención mayor que la de su plan, el trigger `candidate_set_expires_at` aplica el tope del plan ([[Cron_y_Retencion]]).
- Trigger de auditoría `audit_tenant_settings` ([[Tabla_Audit_Logs]]).

## Relacionado
[[ADR_09_Settings_por_Tenant]] · [[Flujo_Scoring]] · [[Cron_y_Retencion]] · [[Flujo_Emails]]
