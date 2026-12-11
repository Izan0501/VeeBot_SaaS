---
tipo: tabla
dominio: candidatos
estado: verificado-local
schema: public
migracion: 20260914120400_candidates.sql · 20260915120000_review_hardening.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, candidatos]
---

# Tabla_Candidatos — `public.candidates`

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| id | uuid | PK; U `(tenant_id, id)` | `candidates._id` |
| tenant_id | uuid | NN, FK→[[Tabla_Tenants]] CASCADE | antes `user_id` |
| full_name | text | NN, CK 1–200 | `name` |
| email | citext | null, CK formato | `email` |
| phone | text | CK ≤ 40 | 🆕 |
| source | text | NN, default `upload`, CK en (upload, demo_seed, import, api) | `/seed` → demo_seed |
| pipeline_stage | pipeline_stage | NN, default `new` | `status` Entrevista/Rechazado |
| stage_changed_at | timestamptz | NN; lo mantiene un trigger | 🆕 |
| uploaded_by | uuid | FK→`auth.users` SET NULL | `user_id` |
| expires_at | timestamptz | lo calcula un trigger (retención) | 🆕 |
| legacy_mongo_id | text | U | ETL |
| created_at / updated_at | timestamptz | NN | `upload_date` |

> Los datos de IA (rol, score, summary, skills) viven en [[Tabla_Candidate_Analyses]] y [[Tabla_Candidate_Skills]] (3NF). Para listar se usa [[Vista_Candidate_List]].

## Triggers
- `candidate_set_expires_at` (BEFORE INSERT): `created_at` + retención efectiva, con el plan vigente como tope; el tenant solo puede acortarla (🔁 R28, [[Cron_y_Retencion]]). Un `expires_at` explícito solo puede venir del backend o del ETL.
- `candidate_touch_stage` (BEFORE UPDATE): actualiza `stage_changed_at`.
- `log_candidate_stage_change` (AFTER INSERT/UPDATE, 🔁 R1): escribe en [[Tabla_Candidate_Stage_Events]].
- `enqueue_candidate_vector_delete` (AFTER DELETE): cola `vector_sync` con `delete_prefix` (🔁 R12: se omite si el tenant se está borrando).
- `audit_candidates_delete` (`audit_row`, al borrar) y `set_updated_at`.

## Acceso
- SELECT: miembros.
- INSERT: owner/admin/recruiter, con `uploaded_by = auth.uid()`. El GRANT cubre solo `id`, `tenant_id`, `full_name`, `email`, `phone`, `source`, `pipeline_stage` y `uploaded_by`: el cliente no puede fijar `expires_at`, `created_at`, `stage_changed_at`, `updated_at` ni `legacy_mongo_id` (🔁 R27).
- UPDATE: esos mismos roles, con GRANT solo sobre `full_name`, `email`, `phone` y `pipeline_stage` (🔁 R20).
- DELETE: owner/admin, o el recruiter que lo subió.

Ver [[RLS_Matriz]] · Origen [[Mongo_candidates]] · [[ADR_07_Estado_Descompuesto]]
