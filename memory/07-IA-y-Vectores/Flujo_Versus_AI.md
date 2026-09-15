---
tipo: flujo
dominio: ia
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, gemini, versus]
---

# ⚔️ Flujo: Versus AI

1. Se verifica que A y B son visibles para el usuario (cliente del usuario) y que A ≠ B.
2. Se toman los análisis vigentes de A y B ([[Tabla_Candidate_Analyses]]); si alguno no tiene, se responde 409.
3. **Caché:** si existe [[Tabla_Versus_AI]] con la misma clave `(tenant, analysis_a, analysis_b, prompt_template)`, se devuelve sin llamar a Gemini ni consumir cuota.
4. `consume_quota(tenant, 'comparisons')`: la feature está deshabilitada en starter ([[Planes_y_Limites]]).
5. Prompt `versus` activo (temp 0.5, JSON): por cada candidato van rol, score, skills y summary, más 2–3 chunks como evidencia.
6. Respuesta `{winner, reason, advantage_a[], advantage_b[], verdict}` → `winner_candidate_id` + [[Tabla_Comparison_Advantages]] + [[Tabla_AI_Requests]], en una sola transacción.

Reemplaza `/analyze/compare` y `compareWithGemini` en el navegador ([[H02_IDOR_Endpoints]]).
