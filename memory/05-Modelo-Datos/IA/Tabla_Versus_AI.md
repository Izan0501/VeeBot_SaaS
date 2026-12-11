---
tipo: tabla
dominio: ia
estado: verificado-local
schema: public
migracion: 20260914120500_ai.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, ia, versus]
---

# Tabla_Versus_AI — `public.candidate_comparisons`

| Columna | Tipo | Restricciones | JSON de Gemini |
|---|---|---|---|
| id | uuid | PK; U `(tenant_id, id)` | — |
| tenant_id | uuid | NN | — |
| candidate_a_id / candidate_b_id | uuid | NN; FK→[[Tabla_Candidatos]] CASCADE; CK `a <> b` | selectores A y B |
| analysis_a_id / analysis_b_id | uuid | NN; FK triple `(tenant_id, analysis_x_id, candidate_x_id)`→[[Tabla_Candidate_Analyses]] CASCADE | clave de caché |
| winner_candidate_id | uuid | null = empate; CK en (a, b) | `winner` "A"/"B" |
| reason | text | NN, CK ≤ 200 | `reason` |
| verdict | text | NN | `verdict` |
| prompt_template_id | uuid | NN, FK→[[Tabla_Prompt_Templates]] RESTRICT | — |
| ai_request_id | uuid | FK→[[Tabla_AI_Requests]] SET NULL (ai_request_id) | — |
| requested_by | uuid | FK→`auth.users` SET NULL | — |
| created_at | timestamptz | NN | — |

- **Caché:** U `(tenant_id, analysis_a_id, analysis_b_id, prompt_template_id)`. Si ya existe, no se llama a Gemini ([[Flujo_Versus_AI]]).
- **Ventajas:** [[Tabla_Comparison_Advantages]].
- **Acceso:** SELECT miembros (pool compartido); escritura solo backend.
