---
tipo: seguridad
dominio: seguridad
estado: aprobado
migracion: 20260914120000_extensions_schemas.sql · 20260914121000_rls_policies_grants.sql
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, rls, grants, supabase]
---

# 🛡️ RLS: base y privilegios

## Principios
1. RLS activa en el **100 %** de las tablas de `public`. En `platform`, activa y sin políticas (solo accede service_role).
2. **Mínimo privilegio:** se revoca todo a `anon` y `authenticated` y se concede tabla por tabla, y columna por columna cuando aplica.
3. `auto_expose_new_tables` no está definido en `config.toml` (vale `true` por defecto). Respaldo: event trigger `ensure_rls` (🔁 R23) que activa RLS en toda tabla nueva de `public`.
4. Las funciones de política son `security definer`, están en `private` y llevan `search_path = ''`.

## Privilegios
| Rol | Privilegios |
|---|---|
| `anon` | SELECT en `plans` y `plan_entitlements`; EXECUTE en `get_tenant_branding` |
| `authenticated` | SELECT en todas las tablas y en la vista de `public`; escritura según [[RLS_Matriz]] (ver columnas abajo); EXECUTE en `create_organization_tenant` y `accept_invitation`; USAGE en `private` + EXECUTE en los helpers |
| `service_role` | ALL en `public` y `platform` (ignora RLS); EXECUTE en `consume_quota` |
| `supabase_auth_admin` | SELECT en `profiles` y `tenant_memberships` (con políticas propias) + EXECUTE en el hook |

## GRANT por columna (UPDATE)
| Tabla | Columnas |
|---|---|
| `tenants` | name |
| `tenant_branding` | logo_path, primary_color, accent_color, secondary_color, theme_mode |
| `tenant_settings` | ai_niche, min_score_threshold, medium_band_width, auto_reject_enabled, data_retention_days, default_locale, email_from_name, email_reply_to |
| `profiles` | full_name, avatar_path, locale, last_active_tenant_id |
| `candidates` | full_name, email, phone, pipeline_stage |
| `tenant_memberships` | role, status |
| `interviews` | interviewer_user_id, interview_type, status, scheduled_at, duration_minutes, meeting_url, location, outcome_notes, twin_conversation_id |
| `email_templates` | subject, body_text, allowed_variables, is_active, version |

## Sin escritura para `authenticated` ([[ADR_05_IA_Solo_Backend]])
`candidate_documents`, `candidate_document_chunks`, `candidate_analyses`, `skills`, `candidate_skills`, `candidate_comparisons`, `comparison_advantages`, `ai_messages` (solo DELETE vía cascada de conversación), `ai_requests`, `email_messages`, `email_events`, `subscriptions`, `usage_counters`, `audit_logs`, `candidate_stage_events`, `plans`, `plan_entitlements`.

Ver [[RLS_Patrones]] · [[Integridad_Service_Role]]
