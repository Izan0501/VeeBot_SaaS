---
tipo: hallazgo
dominio: billing
severidad: media
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, cuotas, concurrencia]
---

# H10 · Paywall no atómico y límites inconsistentes

## Evidencia
- Lee `user_usage` y después hace `$inc` (`candidates.py:303-314`, `377-384` + `404-411`, `586-605`).
- La UI promete "5 CVs al mes" y "4 mensajes/chat" (`Pricing.jsx:49`, `ComparisonTable.jsx:30-32`); el backend aplica 3 consultas de por vida.

## Impacto
- Con peticiones en paralelo se supera el límite.
- El usuario ve límites distintos de los reales.

## Resolución en el modelo
- [[Cuota_Atomica]]: `INSERT … ON CONFLICT DO UPDATE … WHERE`.
- Límites como datos en [[Tabla_Plan_Entitlements]].
- Decisiones pendientes en [[Planes_y_Limites]].
