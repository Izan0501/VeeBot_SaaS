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

# Tabla_Usage_Counters — `public.usage_counters`

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| tenant_id | uuid | PK(1), FK→[[Tabla_Tenants]] CASCADE | `user_usage.user_id` → tenant personal |
| metric | quota_metric | PK(2) | `ai_queries_count` / `digital_twin_count` |
| period_start | date | PK(3); `1970-01-01` si el reset es `never` | — |
| used | integer | NN, default 0, CK ≥ 0 | — |
| updated_at | timestamptz | NN | — |

- **Escritura** solo con `private.consume_quota()` o su wrapper `public.consume_quota()` (ejecutable solo por service_role): [[Cuota_Atomica]].
- **Lectura:** miembros, para mostrar "X de N consultas restantes".
- Borrar chats **no** reduce `used` ([[ADR_04_Visibilidad_Pool_Chats_Privados]]).

Origen: [[Mongo_user_usage]] · Resuelve [[H10_Paywall_No_Atomico]]
