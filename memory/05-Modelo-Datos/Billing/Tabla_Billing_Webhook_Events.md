---
tipo: tabla
dominio: billing
estado: verificado-local
schema: platform
migracion: 20260914120300_billing.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, platform, webhooks]
---

# Tabla_Billing_Webhook_Events — `platform.billing_webhook_events`

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| provider | text | NN, default `lemonsqueezy` |
| event_name | text | NN (`subscription_created`, `subscription_updated`, `subscription_cancelled`, `subscription_expired`, `subscription_payment_success`, `subscription_payment_failed`, `order_created`…) |
| payload_sha256 | text | NN, U (idempotencia), CK hex |
| payload | jsonb | NN |
| signature_valid | boolean | NN |
| tenant_id | uuid | FK→[[Tabla_Tenants]] ON DELETE SET NULL |
| processed_at | timestamptz | null |
| error | text | null |
| received_at | timestamptz | NN |

**Acceso:** esquema `platform`, solo backend. El registro contable se conserva aunque se borre el tenant.

Ver [[Lemon_Squeezy]] · [[Tabla_Subscriptions]]
