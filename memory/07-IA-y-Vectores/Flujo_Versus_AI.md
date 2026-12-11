---
tipo: flujo
dominio: ia
estado: implementado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
tags: [veebot, gemini, versus]
---

# ⚔️ Flujo: Versus AI

1. Se verifica que A y B son visibles para el usuario (cliente del usuario) y que A ≠ B.
2. Se toman los análisis vigentes de A y B ([[Tabla_Candidate_Analyses]]); si alguno no tiene, se responde 409.
3. **Caché:** si existe [[Tabla_Versus_AI]] con la misma clave `(tenant, analysis_a, analysis_b, prompt_template)`, se devuelve sin llamar a la IA ni consumir cuota. Cambiar de modelo crea una versión nueva del prompt, así que **invalida la caché sola** ([[ADR_15_Proveedor_IA_Multi]]).
4. `consume_quota(tenant, 'comparisons')`: la feature está deshabilitada en starter ([[Planes_y_Limites]]).
5. Prompt `versus` activo (temp 0.5, JSON): por cada candidato van rol, score, skills y summary, más 2–3 chunks como evidencia.
6. Respuesta `{winner, reason, advantage_a[], advantage_b[], verdict}` → `winner_candidate_id` + [[Tabla_Comparison_Advantages]] + [[Tabla_AI_Requests]], en una sola transacción.

Reemplaza `/analyze/compare` y `compareWithGemini` en el navegador ([[H02_IDOR_Endpoints]]).

## Detalles de implementación (checkpoint 4)
- La caché se consulta por `comparisons_cache_key` en los dos órdenes posibles (A/B y B/A): comparar 1 con 2 y 2 con 1 es la misma comparación, y la respuesta se invierte al devolverla.
- La inserción usa `on conflict (comparisons_cache_key) do nothing` y relee: dos pedidos simultáneos no rompen, uno reutiliza el resultado del otro.
- `winner` `"A"`/`"B"` se traduce a `winner_candidate_id`; las ventajas van a [[Tabla_Comparison_Advantages]] con su `position`.
- `reason` se recorta a 200 caracteres (CHECK de la tabla) antes de insertar.
