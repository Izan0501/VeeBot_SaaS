---
tipo: seguridad
dominio: seguridad
estado: verificado-local
migracion: 20260914120900_functions_triggers.sql · 20260914121100_auth_hook.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, auth, rpc, hook]
---

# 🔑 Auth hook, trigger de signup y RPCs

## Trigger `on_auth_user_created` → `private.handle_new_user()`
- Crea [[Tabla_Profiles]]. `full_name` sale de `raw_user_meta_data.full_name`, o del email.
- Si `signup_intent` no es `organization` ni `invited`, crea además:
  - un tenant `personal` con subdominio `u-<12 hex>` (🔁 R3);
  - su branding, sus settings y la membership `owner`;
  - `last_active_tenant_id` apuntando a ese tenant.

## RPCs públicas
| Función | Ejecutan | Tipo | Qué hace |
|---|---|---|---|
| `create_organization_tenant(p_name, p_subdomain, p_ai_niche, p_primary_color, p_accent_color, p_secondary_color)` | authenticated | security definer | Valida subdominio y límite de 5 organizaciones (🔁 R4); crea tenant, branding, settings y owner; devuelve `tenant_id` |
| `accept_invitation(p_token)` | authenticated | security definer | Compara sha256 y el email de `auth.users`; crea o reactiva la membership; marca `accepted_at` |
| `get_tenant_branding(p_subdomain)` | anon, authenticated | security definer | Devuelve solo `company_name`, colores, `theme_mode` y `logo_path` (excepción documentada del advisor) |
| `consume_quota(p_tenant_id, p_metric, p_amount)` | **service_role** | security definer (llama a `private.consume_quota`) | Cuota atómica ([[Cuota_Atomica]]) |

## Custom Access Token Hook (`public.custom_access_token_hook`)
- **Sin** `security definer`, como recomienda Supabase. Tiene GRANT explícito a `supabase_auth_admin` y políticas de SELECT para ese rol en `profiles`, `tenant_memberships` y `tenants` (lee `tenants` para comprobar que el tenant esté activo).
- ✅ Verificado con GoTrue local (2026-09-15): al registrarse, el JWT trae `active_tenant_id` del tenant personal y `tenant_role = owner`; tras crear una organización y volver a iniciar sesión, los claims apuntan a la organización.
- Agrega en `app_metadata` los claims `active_tenant_id` y `tenant_role` (lee `profiles.last_active_tenant_id` y la membership activa).
- Configuración local en `supabase/config.toml`: `[auth.hook.custom_access_token]` con `uri = "pg-functions://postgres/public/custom_access_token_hook"`.
- En la nube se activa en Dashboard → Authentication → Hooks.

> [!danger] Los claims son de conveniencia
> RLS **no** confía en ellos: consulta las membresías en vivo. Así, revocar una membership surte efecto al instante aunque el JWT siga vigente.

Ver [[ADR_01_Supabase_Auth]] · [[ADR_02_Tenant_Obligatorio]] · [[RLS_Base_y_Grants]]
