---
tipo: adr
dominio: ia
estado: aprobado
confirmado_por_usuario: 2026-09-14
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, ia, gemini, seguridad]
---

# ADR-05 · Solo el backend escribe artefactos de IA

## Contexto
- El navegador llama a Gemini con `VITE_GEMINI_API_KEY`, que queda expuesta en el bundle ([[Gemini_Actual]]).
- El backend guarda score, skills y summary tal como los manda el cliente ([[H04_Score_Falsificable]]).
- No se registran tokens, costo ni errores.

## Decisión (confirmada por el usuario)
- FastAPI es el **único** que llama a Gemini.
- Con service role, solo FastAPI escribe [[Tabla_Candidate_Analyses]], [[Tabla_Skills]], [[Tabla_Candidate_Skills]], [[Tabla_Versus_AI]], [[Tabla_Comparison_Advantages]], [[Tabla_AI_Messages]], [[Tabla_AI_Requests]] y [[Tabla_Usage_Counters]].
- El rol `authenticated` **no tiene GRANT ni políticas** de escritura en esas tablas ([[RLS_Base_y_Grants]]).

## Consecuencias
- El cambio de código se hace en `refactor/ai-gateway-backend` ([[Ramas_Git]]).
- Costos, tokens y latencia quedan trazables.
- Las cuotas se consumen de forma atómica ([[Cuota_Atomica]]).

## Relacionado
[[Flujo_Scoring]] · [[Flujo_Digital_Twin]] · [[Flujo_Versus_AI]] · [[Flujo_Asistente_Dashboard]] · [[Integridad_Service_Role]]
