---
tipo: tabla
dominio: email
estado: verificado-local
schema: public
migracion: 20260914120600_interviews_email.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, email]
---

# Tabla_Email_Events — `public.email_events` (opcional)

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| tenant_id / email_message_id | uuid | NN; FK→[[Tabla_Email_Messages]] CASCADE |
| event_type | text | NN, CK en (delivered, opened, clicked, bounced, complained) |
| payload | jsonb | null |
| occurred_at | timestamptz | NN |
| created_at | timestamptz | NN |

- **Se alimenta** con los webhooks del proveedor transaccional (rama `feature/email-provider`, ver [[Ramas_Git]]).
- **Acceso:** SELECT miembros; escritura solo backend.
