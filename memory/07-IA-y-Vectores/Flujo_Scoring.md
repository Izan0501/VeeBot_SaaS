---
tipo: flujo
dominio: ia
estado: implementado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
tags: [veebot, gemini, scoring]
---

# 🎯 Flujo: scoring de CV (Gemini 3.5 Flash-Lite)

**Disparador:** cola `ai_scoring` o re-análisis manual. **Ejecuta:** backend con service role ([[ADR_05_IA_Solo_Backend]]).

1. `consume_quota(tenant, 'cv_uploads')` al subir el CV (no al analizar); si devuelve `false`, 403 "Premium Feature" ([[Cuota_Atomica]]).
2. Carga el prompt activo `cv_scoring` ([[Tabla_Prompt_Templates]]) y `tenant_settings.ai_niche` y el umbral ([[Tabla_Tenant_Settings]]).
3. Entrada: `extracted_text` (hasta ~6000 caracteres o los chunks más relevantes).
4. Llamada al proveedor que indica el template (`provider`, hoy `google` con `gemini-3.5-flash-lite`) en modo JSON: `{role, score, skills[], summary, score_breakdown}`. Si está saturado, el router reintenta con Groq y lo registra ([[ADR_15_Proveedor_IA_Multi]]).
5. Inserta [[Tabla_AI_Requests]] (éxito o error, tokens, latencia, costo).
6. **Transacción:**
   - Inserta [[Tabla_Candidate_Analyses]]; el trigger baja el `is_current` del análisis anterior.
   - `fit_tier`: high si `score ≥ threshold`, medium si `score ≥ threshold − medium_band`, low en otro caso.
   - Guarda `threshold_snapshot = threshold`.
   - Upsert en [[Tabla_Skills]] y reemplazo de [[Tabla_Candidate_Skills]].
   - Si `auto_reject_enabled` y `fit_tier = low`: `auto_rejected = true`, `set_config('app.stage_reason','auto_reject', true)` y `update candidates set pipeline_stage = 'auto_rejected'`. El trigger registra el evento.

Reemplaza `PATCH /candidates/{id}/analysis` ([[H04_Score_Falsificable]]).
