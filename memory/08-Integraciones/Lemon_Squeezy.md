---
tipo: flujo
dominio: billing
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, lemonsqueezy, pagos, webhooks]
---

# 🍋 Lemon Squeezy

## Checkout
POST `/payments/create-checkout` manda `checkout_data.custom = {tenant_id, user_id}`. Hoy manda `user_email` y `user_id` de Mongo.

## Webhook
1. Valida la firma HMAC `X-Signature` con `LEMON_WEBHOOK_SECRET`.
2. Calcula el sha256 del body e inserta en [[Tabla_Billing_Webhook_Events]] con `on conflict do nothing`. Si ya existía, responde 200: idempotente.
3. Resuelve `tenant_id` desde `meta.custom_data.tenant_id`, **nunca** por email ([[H11_Webhook_Sin_Degradacion]]).
4. Upsert en [[Tabla_Subscriptions]] por `provider_subscription_id`:

| Evento | Resultado |
|---|---|
| `subscription_created` / `subscription_updated` / `subscription_resumed` | status según el payload (`on_trial`, `active`, `past_due`, `paused`…), `plan_id` por `lemon_variant_id` |
| `subscription_payment_success` | `active`, `current_period_end` |
| `subscription_payment_failed` | `past_due` |
| `subscription_cancelled` | `cancelled` + `cancel_at` (sigue vigente hasta `ends_at`) |
| `subscription_expired` | `expired` → el tenant vuelve a starter ([[Cuota_Atomica]]) |

5. Marca `processed_at`, o `error` si falla.

## Portal
POST `/payments/create-portal` usa `subscriptions.provider_customer_id`.

Rama: `feature/lemonsqueezy-subscription-lifecycle` ([[Ramas_Git]]) · Límites: [[Planes_y_Limites]]
