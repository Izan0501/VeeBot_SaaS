---
tipo: tabla
dominio: email
estado: verificado-local
schema: public
migracion: 20260914120600_interviews_email.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, email, outbox]
---

# Tabla_Email_Messages — `public.email_messages` (outbox + log)

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK; U `(tenant_id, id)` |
| tenant_id | uuid | NN, FK→[[Tabla_Tenants]] CASCADE |
| template_id | uuid | FK simple→[[Tabla_Plantillas_Email]] SET NULL, validado por trigger |
| template_version | integer | snapshot |
| candidate_id | uuid | FK→[[Tabla_Candidatos]] SET NULL (candidate_id) |
| interview_id | uuid | FK→[[Tabla_Entrevistas]] SET NULL (interview_id) |
| sent_by | uuid | FK→`auth.users` SET NULL |
| to_email | citext | NN, CK formato |
| fallback_to_sender | boolean | NN, default false (sin email del candidato se envía al reclutador) |
| subject_rendered / body_html_rendered | text | NN (HTML **escapado**, [[H18_HTML_Injection_Emails]]) |
| status | email_status | NN, default `queued`; CK: `sent`/`delivered` exigen `sent_at` |
| provider | text | NN, default `smtp_gmail` |
| provider_message_id | text | null |
| attempts | smallint | NN, default 0 |
| last_error | text | null |
| queued_at / sent_at / created_at | timestamptz | queued_at y created_at NN |

- **Trigger `check_email_template_tenant` (🔁 R25):** la plantilla debe ser del sistema o del mismo tenant.
- **Acceso:** SELECT miembros; escritura solo backend (cuota `emails_sent`, [[Flujo_Emails]]).
