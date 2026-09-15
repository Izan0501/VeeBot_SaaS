---
tipo: tabla
dominio: ia
estado: verificado-local
schema: public
migracion: 20260914120500_ai.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, ia, scoring]
---

# Tabla_Candidate_Analyses — `public.candidate_analyses` (scoring)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| id | uuid | PK; U `(tenant_id, id)`; U `(tenant_id, id, candidate_id)` | — |
| tenant_id / candidate_id | uuid | NN; FK→[[Tabla_Candidatos]] CASCADE | — |
| document_id | uuid | FK triple `(tenant_id, document_id, candidate_id)`→[[Tabla_Candidate_Documents]] SET NULL (document_id) | — |
| ai_request_id | uuid | FK→[[Tabla_AI_Requests]] SET NULL (ai_request_id) | — |
| prompt_template_id | uuid | NN, FK→[[Tabla_Prompt_Templates]] RESTRICT | legacy: `cv_scoring` v1 |
| inferred_role | text | NN, CK ≤ 200 | `role` |
| role_family | text | CK ≤ 100 | `normalizeRole()` |
| score | smallint | NN, CK 0–100 | `score` |
| summary | text | NN | `summary` |
| score_breakdown | jsonb | null | experiencia, profundidad, impacto, penalizaciones |
| fit_tier | fit_tier | NN | `status` Alto/Medio/Bajo |
| threshold_snapshot | smallint | NN, CK 0–100 | umbral vigente al analizar |
| auto_rejected | boolean | NN, default false; CK solo si `fit_tier = low` | "Rechazado Automático" |
| raw_response | jsonb | NN, default `{}` | `ai_analysis_raw` |
| is_current | boolean | NN, default true; U parcial `(candidate_id)` WHERE `is_current` | — |
| created_at | timestamptz | NN | `analysis_date` |

- **Trigger `demote_previous_analysis` (🔁 R21):** antes de insertar uno con `is_current`, pone en `false` el anterior del mismo candidato.
- **Acceso:** SELECT miembros; escritura solo backend ([[Flujo_Scoring]]).
