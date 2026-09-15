---
tipo: tabla
dominio: tenancy
estado: verificado-local
schema: public
migracion: 20260914120200_tenancy.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, tenancy, auth]
---

# Tabla_Profiles — `public.profiles`

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| id | uuid | PK, FK→`auth.users` ON DELETE CASCADE | `users._id` (UUID nuevo) |
| full_name | text | NN, default `''`, CK ≤ 200 | `users.name` |
| avatar_path | text | null | 🆕 |
| locale | text | NN, default `es`, CK locale | 🆕 |
| last_active_tenant_id | uuid | FK→[[Tabla_Tenants]] ON DELETE SET NULL | 🆕 (redirección y claim) |
| legacy_mongo_id | text | U | ETL |
| created_at / updated_at | timestamptz | NN | `users.created_at` |

> El email **no** se duplica: vive en `auth.users` (3NF).

## Acceso
- INSERT: trigger `handle_new_user` ([[Auth_Hook_y_RPCs]]).
- SELECT: uno mismo y compañeros de tenant.
- UPDATE: uno mismo, con GRANT solo sobre `full_name`, `avatar_path`, `locale` y `last_active_tenant_id`. El CHECK exige que `last_active_tenant_id` sea un tenant del que es miembro.
- `supabase_auth_admin` lo lee para el hook de claims.

## Relacionado
[[ADR_01_Supabase_Auth]] · [[Mongo_users]] · [[RLS_Matriz]]
