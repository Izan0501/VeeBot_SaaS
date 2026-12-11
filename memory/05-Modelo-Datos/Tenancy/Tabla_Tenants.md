---
tipo: tabla
dominio: tenancy
estado: verificado-local
schema: public
migracion: 20260914120200_tenancy.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, tenancy]
---

# Tabla_Tenants — `public.tenants`

> Raíz multi-tenant: agencia (`organization`) o espacio personal (`personal`).

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| id | uuid | PK, default `gen_random_uuid()` | `tenants._id` |
| name | text | NN, CK longitud 2–100 | `name` |
| subdomain | citext | NN, U, CK `^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`, no reservado (trigger) | `subdomain` |
| kind | tenant_kind | NN, default `organization` | 🆕 |
| status | tenant_status | NN, default `active` | 🆕 |
| created_by | uuid | FK→`auth.users` ON DELETE SET NULL | 🆕 |
| deleted_at | timestamptz | CK: `status = pending_deletion` ⇔ `deleted_at` no nulo | 🆕 |
| legacy_mongo_id | text | U | ETL |
| created_at / updated_at | timestamptz | NN, default `now()` | `created_at` / `updated_at` |

## Triggers
- `validate_tenant_subdomain`: pasa el subdominio a minúsculas sin espacios y rechaza los de [[Tabla_Reserved_Subdomains]].
- `set_updated_at` (moddatetime).
- `enqueue_tenant_namespace_delete`: al borrar, encola `delete_namespace` ([[Colas_pgmq]]).

## 🔁 Refinamientos
- **R3:** los tenants personales reciben subdominio `u-<12 hex>` ([[ADR_02_Tenant_Obligatorio]]).
- **R4:** máximo 5 tenants organización por owner.

## RLS
- SELECT: miembros.
- UPDATE: owner/admin, solo la columna `name`.
- INSERT: RPC `create_organization_tenant` o trigger de signup.
- DELETE: purga por cron o backend.

Ver [[RLS_Matriz]] · [[Auth_Hook_y_RPCs]].

## Relacionado
[[Tabla_Tenant_Branding]] · [[Tabla_Tenant_Settings]] · [[Tabla_Tenant_Memberships]] · [[Mongo_tenants]]
