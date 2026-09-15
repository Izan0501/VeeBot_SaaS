---
tipo: tabla
dominio: billing
estado: verificado-local
schema: public
migracion: 20260914120300_billing.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, billing]
---

# Tabla_Plans — `public.plans`

| Columna | Tipo | Restricciones | Nota |
|---|---|---|---|
| id | text | PK, CK `^[a-z][a-z0-9_]{1,30}$` | `starter`, `agency` |
| name | text | NN | — |
| price_cents | integer | NN, CK ≥ 0 | 0 / 2900 |
| currency | text | NN, default `USD`, CK ISO de 3 letras | — |
| billing_interval | text | NN, default `month`, CK en (month, year) | — |
| lemon_variant_id | text | U, null | se configura por entorno |
| data_retention_days | integer | null = ilimitada, CK > 0 | starter: 25 |
| is_active | boolean | NN, default true | — |
| created_at | timestamptz | NN | — |

**Acceso:** lectura para `anon` y `authenticated` (precios públicos); escritura solo por la plataforma. **Seed:** ver [[Planes_y_Limites]].

## Relacionado
[[Tabla_Plan_Entitlements]] · [[Tabla_Subscriptions]] · [[ADR_03_Plan_vs_Rol]]
