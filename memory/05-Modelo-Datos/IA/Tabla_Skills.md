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

# Tabla_Skills — `public.skills` (catálogo por tenant)

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK; U `(tenant_id, id)` |
| tenant_id | uuid | NN, FK→[[Tabla_Tenants]] CASCADE |
| name | text | NN, CK 1–100 (forma que se muestra) |
| normalized_name | text | NN, CK en minúsculas; U `(tenant_id, normalized_name)` |
| created_at | timestamptz | NN |

- **Por qué por tenant:** las etiquetas salen de CVs de cada cliente; un catálogo global filtraría texto entre tenants ([[ADR_04_Visibilidad_Pool_Chats_Privados]]).
- **Normalización** (en el backend): minúsculas, sin espacios extra, sin acentos.
- **Acceso:** SELECT miembros; escritura solo backend.

Ver [[Tabla_Candidate_Skills]]
