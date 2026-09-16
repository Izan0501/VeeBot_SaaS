---
tipo: hallazgo
dominio: billing
severidad: alta
estado: cerrado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
tags: [veebot, hallazgo, lemonsqueezy]
---

# H11 · El webhook de Lemon Squeezy nunca baja de plan

## Evidencia
- Solo procesa `order_created`, `subscription_created`, `subscription_payment_success` y `subscription_updated`, y siempre pone `role = Premium` (`payments.py:94-141`).
- Identifica al usuario por email, con fallback al email de facturación.
- No hay idempotencia.

## Impacto
- Si el usuario cancela, expira o falla el pago, sigue siendo Premium.
- Un email de facturación distinto no se asocia a ninguna cuenta.

## Resolución en el modelo
- Estados de [[Tabla_Subscriptions]].
- Idempotencia con `payload_sha256` en [[Tabla_Billing_Webhook_Events]].
- Custom data `{tenant_id}` ([[Lemon_Squeezy]]).

## Resolución ✅ (checkpoint 5, 2026-09-16)
- `server/api/payments.py` valida la firma sobre el body crudo, registra el evento con su sha256 (idempotente) y **solo** identifica el tenant por `meta.custom_data.tenant_id`.
- Maneja los eventos de baja: `subscription_cancelled`, `subscription_expired` y `subscription_payment_failed` actualizan el estado, y al expirar el tenant vuelve a starter.
- Falla cerrado: sin `tenant_id`, con otra variante o con un evento desconocido responde `{"status": "ignored"}` y no toca ninguna suscripción.
- Verificado en `server/tests/test_api_payments.py`: firma inválida (401 y registro), payload repetido (`duplicate`), alta que deja `plan = agency` y `role = Premium`, y expiración que devuelve a `starter`/`Free`.
- La rama `feature/lemonsqueezy-subscription-lifecycle` queda absorbida en su parte de servidor ([[Ramas_Git]]).
