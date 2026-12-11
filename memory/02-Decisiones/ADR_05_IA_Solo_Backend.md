---
tipo: adr
dominio: ia
estado: implementado
confirmado_por_usuario: 2026-09-14
rama: refactor/ai-gateway-backend
actualizado: 2026-09-16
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
- El cambio de código se hizo en `refactor/ai-gateway-backend` ([[Ramas_Git]] · [[Bitacora_refactor-ai-gateway-backend]]).
- Costos, tokens y latencia quedan trazables.
- Las cuotas se consumen de forma atómica ([[Cuota_Atomica]]).

## Estado ✅ (2026-09-16)
- **Backend:** las cuatro features corren en `server/api/ai.py` y `server/workers/ai_scoring.py`, detrás de un router de proveedores (`integrations/ai_router.py`) con Gemini y Groq ([[ADR_15_Proveedor_IA_Multi]]). Sigue valiendo lo esencial de este ADR: **la IA solo se llama desde el backend**, sea quien sea el proveedor.
- **Frontend:** se eliminó `client/src/api/geminiClient.js` y las cuatro pantallas (`ImportData`, `useDashboard`, `DigitalTwin`, `Comparator`) llaman a los endpoints del backend. `VITE_GEMINI_API_KEY` salió del `client/.env` ([[Variables_Entorno]]).
- **Consecuencia observable:** la clave de Gemini ya no viaja en el bundle y ningún cliente puede fijar un score ([[H04_Score_Falsificable]]) ni saltear la cuota ([[H10_Paywall_No_Atomico]]).

## Relacionado
[[Flujo_Scoring]] · [[Flujo_Digital_Twin]] · [[Flujo_Versus_AI]] · [[Flujo_Asistente_Dashboard]] · [[Integridad_Service_Role]]
