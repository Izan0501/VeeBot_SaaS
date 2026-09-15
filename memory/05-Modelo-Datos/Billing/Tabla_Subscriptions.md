---
tipo: tabla
dominio: billing
estado: verificado-local
schema: public
migracion: 20260914120300_billing.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, billing, lemonsqueezy]
---

# Tabla_Subscriptions — `public.subscriptions`

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| id | uuid | PK | — |
| tenant_id | uuid | NN, FK→[[Tabla_Tenants]] **ON DELETE RESTRICT** | — |
| plan_id | text | NN, FK→[[Tabla_Plans]] RESTRICT | `users.role` / `tenants.subscription.plan` |
| provider | text | NN, default `lemonsqueezy`, CK en (lemonsqueezy, manual) | — |
| provider_customer_id | text | null | `users.customer_id` |
| provider_subscription_id | text | U, null | 🆕 |
| status | subscription_status | NN | 🆕 máquina de estados |
| current_period_end / cancel_at | timestamptz | null | — |
| created_at / updated_at | timestamptz | NN | — |

- U parcial `(tenant_id)` WHERE `status IN ('on_trial','active','past_due','paused')`: como máximo una suscripción vigente por tenant.
- Sin suscripción vigente, el tenant es `starter` (`private.tenant_plan_id()`, ver [[Cuota_Atomica]]).
- **Triggers:** `set_updated_at` y `audit_row`.
- **Acceso:** SELECT para miembros (badge del plan); escritura solo por el backend (webhook de [[Lemon_Squeezy]]).
- **Resuelve** [[H11_Webhook_Sin_Degradacion]].
