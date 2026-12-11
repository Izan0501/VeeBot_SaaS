---
tipo: tabla
dominio: email
estado: verificado-local
schema: public
migracion: 20260914120600_interviews_email.sql · 20260915120000_review_hardening.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, email, plantillas]
---

# Tabla_Plantillas_Email — `public.email_templates`

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| id | uuid | PK; U `(tenant_id, id)` | — |
| tenant_id | uuid | **null = plantilla del sistema**; FK→[[Tabla_Tenants]] CASCADE | `users.email_templates` → tenant |
| template_key | text | NN, CK en (interview_invitation, rejection, talent_report) | `interview`, `rejection`, send-report |
| locale | text | NN, default `es`, CK locale | — |
| subject | text | NN, CK 1–250 | `subject` |
| body_text | text | NN, CK 1–20000 | `body` |
| allowed_variables | text[] | NN, default `{name,role,score,company}` | placeholders |
| version | integer | NN, default 1 | — |
| is_active | boolean | NN, default true | — |
| updated_by | uuid | FK→`auth.users` SET NULL; lo fija un trigger con `auth.uid()` (🔁 R30) | — |
| created_at / updated_at | timestamptz | NN | — |

- U `NULLS NOT DISTINCT (tenant_id, template_key, locale)`: una plantilla por clave e idioma, también para las del sistema.
- **Seed del sistema:** los defaults de `communications.py:200-209` más `talent_report` ([[Email_Actual]]).

## Triggers
- `set_email_template_updated_by` (BEFORE INSERT/UPDATE, 🔁 R30): si hay usuario autenticado, `updated_by = auth.uid()` y se ignora lo que mande el cliente. Sin usuario (backend o seed) conserva el valor recibido.
- `set_updated_at`.

## Acceso
SELECT de las del tenant y las del sistema; INSERT/UPDATE/DELETE owner/admin **solo** si `tenant_id` no es null ([[RLS_Patrones]]).
