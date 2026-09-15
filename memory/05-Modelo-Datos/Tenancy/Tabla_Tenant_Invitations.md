---
tipo: tabla
dominio: tenancy
estado: aprobado
schema: public
migracion: 20260914120200_tenancy.sql
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, tabla, tenancy, invitaciones]
---

# Tabla_Tenant_Invitations — `public.tenant_invitations` (🆕)

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK |
| tenant_id | uuid | NN, FK→[[Tabla_Tenants]] CASCADE |
| email | citext | NN |
| role | tenant_role | NN, CK `role <> 'owner'` |
| token_hash | text | NN, U, CK sha256 hex (el token en claro nunca se guarda) |
| invited_by | uuid | FK→`auth.users` SET NULL; debe ser `auth.uid()` al insertar |
| expires_at | timestamptz | NN, default `now() + 7 days` |
| accepted_at | timestamptz | null |
| created_at | timestamptz | NN |

- U parcial `(tenant_id, email)` WHERE `accepted_at IS NULL`.

## Flujo
1. Un owner o admin inserta la invitación (RLS) y el backend envía el email con el token.
2. El invitado se registra con `signup_intent = invited` y llama a la RPC `accept_invitation(token)` ([[Auth_Hook_y_RPCs]]), que compara el hash y el email y crea la membership.
3. El cron `invitations_expire` limpia las vencidas ([[Cron_y_Retencion]]).

## Acceso
SELECT: miembros. INSERT/DELETE: owner/admin ([[RLS_Matriz]]).
