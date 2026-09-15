---
tipo: estado-actual
dominio: tenancy
estado: legacy
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, mongodb, legacy]
---

# Colección `tenants` (MongoDB)

**Escriben:** `server/routes/onboarding.py:33-46` y `PATCH /auth/branding` (`auth.py:142-145`).
**Leen:** `/auth/login`, `/auth/me` y `/onboarding/branding/{subdomain}`.

| Campo | Tipo | Destino |
|---|---|---|
| `_id` | ObjectId | `tenants.id` (vía `migration.id_map`) |
| `name` | str | [[Tabla_Tenants]] `.name` |
| `subdomain` | str (regex + reservados en `schemas.py:60-69`) | [[Tabla_Tenants]] `.subdomain` |
| `branding.company_logo_url` | str? | [[Tabla_Tenant_Branding]] `.logo_path` |
| `branding.primary_color` / `accent_color` / `secondary_color` | hex | [[Tabla_Tenant_Branding]] |
| `branding.theme_mode` | light, dark o system | [[Tabla_Tenant_Branding]] |
| `ai_niche` | str (hoy no se usa en prompts) | [[Tabla_Tenant_Settings]] `.ai_niche` |
| `subscription.plan` | `"demo"` | plan `starter` ([[Tabla_Plans]]) |
| `subscription.active` | bool | — (no se usa) |
| `created_at` / `updated_at` | datetime (UTC naive) | `timestamptz` |

Ver [[Mapeo_Mongo_SQL]].
