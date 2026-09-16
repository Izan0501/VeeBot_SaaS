---
tipo: flujo
dominio: billing
estado: implementado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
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

> [!warning] En local hace falta un túnel
> La pasarela no puede alcanzar `127.0.0.1:8000`: sin túnel, el checkout abre bien pero el webhook nunca llega y el tenant se queda en `starter`.
>
> ✅ **Verificado el 2026-09-16 con ngrok**: exponiendo el backend y configurando esa URL pública en Lemon Squeezy → Settings → Webhooks (con el mismo `LEMON_WEBHOOK_SECRET` del `.env`), el webhook responde correctamente y el tenant pasa a `agency`. Es el procedimiento a usar en desarrollo.

## Detalles de implementación (checkpoint 5)
- **Firma:** HMAC-SHA256 del body **crudo** comparado con `X-Signature` usando `compare_digest`. Si no coincide, se responde 401 y el evento se registra con `signature_valid = false`: queda la huella del intento.
- **Idempotencia:** `insert … on conflict (payload_sha256) do nothing`. Si la fila ya existía, se responde 200 sin reprocesar.
- **Resolución del plan:** el seed de [[Tabla_Plans]] tiene `lemon_variant_id` en null, así que el backend compara el `variant_id` del payload con `LEMON_VARIANT_ID` ([[Variables_Entorno]]) y solo entonces asigna `agency`. Si no coincide con nada, **no cambia el plan**: registra el error en el evento y responde 200. Falla cerrado, para que un webhook de otro producto no regale una suscripción.
- **Tenant:** solo desde `meta.custom_data.tenant_id` ([[H11_Webhook_Sin_Degradacion]]). Sin ese dato se registra el error y se responde 200, porque reintentar no lo va a arreglar.
- **Upsert:** por `provider_subscription_id`; el índice único parcial de [[Tabla_Subscriptions]] garantiza una sola suscripción vigente por tenant, así que al pasar a `cancelled`/`expired` el tenant vuelve a starter sin borrar la fila.
- **Checkout y portal** exigen rol owner/admin: son acciones de facturación del tenant.

Rama: `feature/lemonsqueezy-subscription-lifecycle` ([[Ramas_Git]]) · Límites: [[Planes_y_Limites]]
