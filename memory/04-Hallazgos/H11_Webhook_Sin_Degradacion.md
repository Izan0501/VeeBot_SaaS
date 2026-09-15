---
tipo: hallazgo
dominio: billing
severidad: alta
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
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

## Rama sugerida
`feature/lemonsqueezy-subscription-lifecycle` ([[Ramas_Git]]).
