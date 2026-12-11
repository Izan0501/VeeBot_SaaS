---
tipo: tabla
dominio: candidatos
estado: verificado-local
schema: public
migracion: 20260914120400_candidates.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, pipeline, auditoria]
---

# Tabla_Candidate_Stage_Events — `public.candidate_stage_events`

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| tenant_id / candidate_id | uuid | NN; FK→[[Tabla_Candidatos]] CASCADE |
| from_stage | pipeline_stage | null en la creación |
| to_stage | pipeline_stage | NN |
| reason | text | NN, default `manual`, CK en (manual, created, auto_reject, email_interview, email_rejection, interview_update, import, system) |
| email_message_id | uuid | FK `(tenant_id, email_message_id)`→[[Tabla_Email_Messages]] SET NULL (email_message_id) |
| actor_user_id | uuid | FK→`auth.users` SET NULL; null = sistema |
| created_at | timestamptz | NN |

## 🔁 R1: la escribe solo un trigger
- `log_candidate_stage_change` (`security definer`) inserta la fila al crear el candidato (`reason = created`) o cuando cambia `pipeline_stage`.
- El backend fija el motivo y el email con `set_config('app.stage_reason', '…', true)` y `set_config('app.stage_email_message_id', '…', true)` dentro de la transacción.
- `authenticated` **no** tiene GRANT de INSERT, así que nadie puede falsificar el historial.

**Acceso:** SELECT para miembros ([[RLS_Matriz]]).

Ver [[ADR_07_Estado_Descompuesto]] · [[Flujo_Emails]]
