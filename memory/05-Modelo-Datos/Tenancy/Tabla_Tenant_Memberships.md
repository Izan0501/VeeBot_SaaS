---
tipo: tabla
dominio: tenancy
estado: aprobado
schema: public
migracion: 20260914120200_tenancy.sql
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, tabla, tenancy, rbac]
---

# Tabla_Tenant_Memberships — `public.tenant_memberships`

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| tenant_id | uuid | PK(1), FK→[[Tabla_Tenants]] CASCADE | `users.tenant_id` |
| user_id | uuid | PK(2), FK→`auth.users` CASCADE | `users._id` |
| role | tenant_role | NN | mapeo de `users.role` ([[Mapeo_Mongo_SQL]]) |
| status | membership_status | NN, default `active` | — |
| invited_by | uuid | FK→`auth.users` SET NULL | — |
| joined_at | timestamptz | null | — |
| created_at | timestamptz | NN | — |

## Triggers
- `guard_last_owner` (🔁 R5): no se puede borrar ni degradar al último owner activo, salvo cuando se borra el tenant en cascada.
- `audit_row` ([[Tabla_Audit_Logs]]).

## Acceso
- SELECT: miembros del tenant.
- INSERT/UPDATE/DELETE: owner/admin. Solo un owner puede crear, modificar o eliminar filas con rol `owner`.
- DELETE propio: cualquier miembro puede abandonar el tenant; `guard_last_owner` impide que se vaya el último owner.
- `supabase_auth_admin` la lee para el hook.
- **Es la base de todos los helpers de RLS** ([[RLS_Patrones]]): `private.user_tenant_ids()` es `security definer`, así que no hay recursión.

## Relacionado
[[ADR_03_Plan_vs_Rol]] · [[Tabla_Tenant_Invitations]] · [[RLS_Matriz]]
