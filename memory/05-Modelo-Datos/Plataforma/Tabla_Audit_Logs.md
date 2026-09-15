---
tipo: tabla
dominio: plataforma
estado: verificado-local
schema: public
migracion: 20260914120700_platform_audit.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, auditoria]
---

# Tabla_Audit_Logs — `public.audit_logs`

| Columna | Tipo | Restricciones |
|---|---|---|
| id | bigint identity | PK |
| tenant_id | uuid | NN, FK→[[Tabla_Tenants]] CASCADE |
| actor_user_id | uuid | FK→`auth.users` SET NULL (`auth.uid()`, null si es el sistema) |
| action | text | NN, CK `^[a-z_]+\.[a-z_]+$` (por ejemplo `tenant_memberships.update`) |
| entity_type | text | NN (nombre de la tabla) |
| entity_id | uuid | null |
| changes | jsonb | `{old, new}`, sin columnas sensibles |
| created_at | timestamptz | NN |

- **Trigger genérico `audit_row`** (`security definer`) en:
  - [[Tabla_Tenant_Memberships]] (I/U/D)
  - [[Tabla_Tenant_Settings]] (U)
  - [[Tabla_Subscriptions]] (I/U/D)
  - [[Tabla_Candidatos]] (D)
- Se omite si el tenant ya no existe (borrado en cascada).
- **Acceso:** SELECT owner/admin; escritura solo por trigger.
