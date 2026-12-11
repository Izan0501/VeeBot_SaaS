---
tipo: tabla
dominio: billing
estado: verificado-local
schema: public
migracion: 20260914120300_billing.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, billing, cuotas]
---

# Tabla_Plan_Entitlements — `public.plan_entitlements`

| Columna | Tipo | Restricciones |
|---|---|---|
| plan_id | text | PK(1), FK→[[Tabla_Plans]] CASCADE |
| metric | quota_metric | PK(2) |
| limit_value | integer | null = ilimitado, CK ≥ 0 |
| reset_interval | reset_interval | NN, default `never` |
| feature_enabled | boolean | NN, default true |

## Seed v1
| Plan | cv_uploads | ai_dashboard_queries | twin_messages | comparisons | emails_sent |
|---|---|---|---|---|---|
| starter | ilimitado 🔁 | 3 (never) | 3 (never) | deshabilitado | deshabilitado |
| agency | ilimitado | ilimitado | ilimitado | ilimitado | ilimitado |

- **🔁 R9:** si falta la fila para un plan y una métrica, `consume_quota` devuelve `false` (se falla cerrado, ver [[Cuota_Atomica]]).
- Las decisiones de producto pendientes están en [[Planes_y_Limites]].
- **Acceso:** lectura para `anon` y `authenticated`; escritura solo por la plataforma.
