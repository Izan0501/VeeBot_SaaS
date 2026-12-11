---
tipo: seguridad
dominio: seguridad
estado: verificado-local
migracion: 20260914120000_extensions_schemas.sql · 20260914121000_rls_policies_grants.sql · 20260915120000_review_hardening.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, rls, grants, supabase]
---

# 🛡️ RLS: base y privilegios

## Principios
1. RLS activa en el **100 %** de las tablas de `public`. En `platform`, activa y sin políticas (solo accede service_role).
2. **Mínimo privilegio:** se revoca todo a `anon` y `authenticated` y se concede tabla por tabla, y columna por columna cuando aplica.
3. `auto_expose_new_tables` no está definido en `config.toml` (vale `true` por defecto). Respaldo: event trigger `ensure_rls` (función `private.rls_auto_enable`, 🔁 R23) que activa RLS en toda tabla nueva de `public`.
4. Las funciones de política son `security definer`, están en `private` y llevan `search_path = ''`.
5. La Data API (PostgREST) expone `public` a cualquier usuario con su JWT: todo lo que `authenticated` puede escribir, lo puede escribir sin pasar por FastAPI. Por eso los GRANT por columna son la defensa real, no el backend.

## Privilegios
| Rol | Privilegios |
|---|---|
| `anon` | SELECT en `plans` y `plan_entitlements`; EXECUTE en `get_tenant_branding` |
| `authenticated` | SELECT en todas las tablas y en la vista de `public`; escritura según [[RLS_Matriz]] (ver columnas abajo); EXECUTE en `create_organization_tenant` y `accept_invitation`; USAGE en `private` + EXECUTE en los helpers |
| `service_role` | ALL en `public` y `platform` (ignora RLS); EXECUTE en `consume_quota` |
| `supabase_auth_admin` | SELECT en `profiles`, `tenant_memberships` y `tenants` (con políticas propias) + EXECUTE en el hook |

## GRANT por columna (INSERT)
| Tabla | Columnas | Motivo |
|---|---|---|
| `candidates` | id, tenant_id, full_name, email, phone, source, pipeline_stage, uploaded_by | 🔁 R27: el cliente no fija `expires_at`, `created_at`, `stage_changed_at`, `updated_at` ni `legacy_mongo_id` |

Las otras tablas con INSERT para `authenticated` lo tienen a nivel de tabla:
- `tenant_invitations`: la política exige `invited_by = auth.uid()`.
- `interviews`: la política exige `scheduled_by = auth.uid()`.
- `email_templates`: el trigger `set_email_template_updated_by` fija `updated_by` (🔁 R30).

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

## Sin INSERT directo
`tenant_memberships`: `authenticated` conserva UPDATE y DELETE, pero no INSERT (🔁 R29). Las altas llegan solo por funciones `security definer`: el trigger de signup, `create_organization_tenant` y `accept_invitation` ([[Auth_Hook_y_RPCs]]).

## Sin escritura para `authenticated` ([[ADR_05_IA_Solo_Backend]])
`candidate_documents`, `candidate_document_chunks`, `candidate_analyses`, `skills`, `candidate_skills`, `candidate_comparisons`, `comparison_advantages`, `ai_messages` (solo DELETE vía cascada de conversación), `ai_requests`, `email_messages`, `email_events`, `subscriptions`, `usage_counters`, `audit_logs`, `candidate_stage_events`, `plans`, `plan_entitlements`.

Ver [[RLS_Patrones]] · [[Integridad_Service_Role]]
