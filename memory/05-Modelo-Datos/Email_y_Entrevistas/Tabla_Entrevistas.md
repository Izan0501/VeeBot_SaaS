---
tipo: tabla
dominio: email
estado: verificado-local
schema: public
migracion: 20260914120600_interviews_email.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, entrevistas]
---

# Tabla_Entrevistas — `public.interviews` (🆕)

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK; U `(tenant_id, id)` |
| tenant_id / candidate_id | uuid | NN; FK→[[Tabla_Candidatos]] CASCADE |
| interviewer_user_id / scheduled_by | uuid | FK→`auth.users` SET NULL |
| interview_type | text | NN, default `screening`, CK en (screening, technical, cultural, final) |
| status | interview_status | NN, default `proposed`; CK: `scheduled` exige `scheduled_at` |
| scheduled_at | timestamptz | null |
| duration_minutes | smallint | CK 5–480 |
| meeting_url | text | CK `^https?://` |
| location | text | CK ≤ 300 |
| outcome_notes | text | null |
| twin_conversation_id | uuid | FK→[[Tabla_AI_Conversations]] SET NULL (twin_conversation_id): preparación con el Twin |
| created_at / updated_at | timestamptz | NN |

- **Flujo:** al enviar `interview_invitation` el backend crea la entrevista en `proposed` y pasa el candidato a `pipeline_stage = interview` ([[Flujo_Emails]]).
- **Acceso:** SELECT miembros; INSERT/UPDATE owner/admin/recruiter (GRANT por columna, sin `tenant_id` ni `candidate_id` en UPDATE); DELETE owner/admin.
