---
tipo: tabla
dominio: ia
estado: verificado-local
schema: public
migracion: 20260914120500_ai.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, ia, skills]
---

# Tabla_Candidate_Skills — `public.candidate_skills`

| Columna | Tipo | Restricciones |
|---|---|---|
| tenant_id | uuid | NN |
| candidate_id | uuid | PK(1); FK `(tenant_id, candidate_id)`→[[Tabla_Candidatos]] CASCADE |
| skill_id | uuid | PK(2); FK `(tenant_id, skill_id)`→[[Tabla_Skills]] CASCADE |
| analysis_id | uuid | NN; FK triple `(tenant_id, analysis_id, candidate_id)`→[[Tabla_Candidate_Analyses]] CASCADE |
| position | smallint | NN, CK ≥ 0 (orden devuelto por la IA) |

- **Reemplazo:** en cada re-análisis el backend borra las skills del candidato e inserta las del análisis nuevo.
- **Analytics** (top skills): `group by skill_id` con índice `(tenant_id, skill_id)`.
- **Acceso:** SELECT miembros; escritura solo backend.

Origen: `candidates.skills[]` ([[Mongo_candidates]])
