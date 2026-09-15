---
tipo: tabla
dominio: tenancy
estado: verificado-local
schema: public
migracion: 20260914120200_tenancy.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, tenancy, branding]
---

# Tabla_Tenant_Branding — `public.tenant_branding` (1:1)

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| tenant_id | uuid | PK, FK→[[Tabla_Tenants]] ON DELETE CASCADE | — |
| logo_path | text | null; ruta en el bucket público `tenant-assets` | `branding.company_logo_url` |
| primary_color | text | NN, default `#6366F1`, CK hex | `branding.primary_color` |
| accent_color | text | NN, default `#A855F7`, CK hex | `branding.accent_color` |
| secondary_color | text | NN, default `#3B82F6`, CK hex | `branding.secondary_color` |
| theme_mode | text | NN, default `system`, CK en (light, dark, system) | `branding.theme_mode` |
| updated_at | timestamptz | NN | — |

## Acceso
- SELECT: miembros.
- UPDATE: owner/admin, con GRANT solo sobre colores, `logo_path` y `theme_mode`.
- Anónimos: RPC `get_tenant_branding(subdomain)` ([[Auth_Hook_y_RPCs]]).
- Se crea al crear el tenant, por trigger o RPC.

## Relacionado
[[Storage_Buckets_y_Politicas]] · [[Frontend_Paginas]] · [[RLS_Matriz]]
