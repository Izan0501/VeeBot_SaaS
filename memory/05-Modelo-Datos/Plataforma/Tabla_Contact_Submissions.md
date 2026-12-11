---
tipo: tabla
dominio: plataforma
estado: verificado-local
schema: platform
migracion: 20260914120700_platform_audit.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, platform, contacto]
---

# Tabla_Contact_Submissions — `platform.contact_submissions`

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| id | bigint identity | PK | — |
| first_name / last_name | text | NN, CK 1–100 | `firstName` / `lastName` |
| email | citext | NN, CK formato | `email` |
| message | text | NN, CK 1–5000 | `message` |
| created_at | timestamptz | NN | — |

- **Origen:** POST `/contact` (hoy solo envía por SMTP).
- **Acceso:** esquema `platform`, solo backend; no pertenece a ningún tenant.
- **Pendiente:** rate limit o captcha en el endpoint ([[Ramas_Git]]).
