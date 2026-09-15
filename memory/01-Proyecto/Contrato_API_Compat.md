---
tipo: proyecto
dominio: backend
estado: aprobado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-15
tags: [veebot, backend, api, contrato, compatibilidad]
---

# 🔌 Contrato de API compatible con el frontend actual

> Mientras el frontend no migre, el backend reescrito conserva **paths, métodos y claves de respuesta**. Solo se agregan claves nuevas, que el frontend ignora. Los errores siguen siendo `{"detail": "..."}` en español ([[ADR_14_Auth_Proxy_Transitorio]] · [[Backend_Endpoints]]).

## `GET /candidates` (cada elemento)
| Clave legacy | Fuente ([[Vista_Candidate_List]]) |
|---|---|
| `id` | `id` |
| `name` | `full_name` |
| `role` | `inferred_role`, o `"Pendiente de análisis"` si no hay análisis |
| `score` | `score`, o 0 si no hay análisis |
| `status` | Etiqueta derivada (tabla siguiente) |
| `date` | `created_at` en el formato actual `%d/%m %H:%M` ([[H14_Fechas_Sin_Anio]]) |
| `summary` · `skills` · `email` | `summary` ("" si falta) · `skills` · `email` |
| **Nuevas** | `created_at` (ISO), `fit_tier`, `pipeline_stage`, `processing_status`, `analyzed_at`, `auto_rejected` |

**`status` legacy.** Es el inverso de [[Mapeo_Mongo_SQL]]; se aplica la primera regla que se cumple:

| # | Condición | `status` |
|---|---|---|
| 1 | `pipeline_stage = auto_rejected` o `auto_rejected` | `Rechazado Automático` |
| 2 | `pipeline_stage = rejected` | `Rechazado` |
| 3 | `pipeline_stage = interview` | `Entrevista` |
| 4 | Sin análisis y `processing_status = extraction_failed` | `Error de extracción` |
| 5 | Sin análisis | `pending_analysis` |
| 6 | `fit_tier` high / medium / low | `Alto Potencial` / `Medio Potencial` / `Bajo Potencial` |

## Auth y tenant
| Endpoint | Respuesta legacy | Fuente |
|---|---|---|
| `POST /auth/login` | `{access_token, token_type, subdomain}` | GoTrue; `subdomain` solo para organizaciones |
| `POST /onboarding` | `{tenant_id, company_name, subdomain, message, access_token}` | admin API + `create_organization_tenant` + login |
| `GET /auth/me` | `{email, name, role, min_score, auto_reject, tenant_config: {company_name, subdomain, branding, ai_niche}}` | profiles, tenant activo, `tenant_branding`, `tenant_settings` y plan |
| `GET /onboarding/branding/{sub}` | `{company_name, primary_color, accent_color, secondary_color, theme_mode, company_logo_url}` | RPC `get_tenant_branding` + URL pública del logo |

Detalle de `GET /auth/me`:
- `role` legacy: `Premium` si el plan vigente es `agency`; si no, `Free`. Así la UI habilita funciones según el plan, no según el rol ([[H17_Roles_Premium_Inconsistentes]]).
- `tenant_config.subdomain` es `null` para tenants personales.
- `branding` trae `primary_color`, `accent_color`, `secondary_color`, `theme_mode` y `company_logo_url`.
- Claves nuevas: `user_id`, `tenant_id`, `tenant_role`, `plan` y `entitlements`.

`PUT /auth/me` (`{name, role, min_score, auto_reject}`):
- Actualiza `profiles.full_name`.
- Actualiza `tenant_settings` solo si el usuario es owner/admin; si otro rol intenta cambiar la configuración, responde 403.
- `role` se ignora ([[H03_Escalada_Privilegios_y_Reset]]).

## Candidatos e IA
| Endpoint | Respuesta legacy (+ nuevas) |
|---|---|
| `POST /upload` | `{status, message, candidates: [{id, name, status: "pending_analysis"}], errors: [{file, status: "error", msg}]}`; ya no incluye `text` (+ `duplicate` por candidato) |
| `GET /candidates/{id}` | `{id, name, role, score, summary, skills, text}`; `text` = `extracted_text` del último documento |
| `POST /analyze` (form `query`) | `{response}` (+ `usage_count`) |
| `GET /chats/history` | `{history: [{id, role: "ai" \| "user", text}], usage_count}` |
| `POST /chat/{id}` (form `query`) | `{response, candidate}` (+ `user_turn_count`) |
| `GET /twins/{id}/memory` | `{history: [{id, role, content}], user_turn_count}`; el conteo sale de `usage_counters` (`twin_messages`) |
| `POST /analyze/compare` | `{winner: "A" \| "B", reason, advantage_a, advantage_b, verdict}` (+ `comparison_id`, `cached`) |
| `GET /settings/templates` | `{rejection: {subject, body}, interview: {subject, body}}`: la plantilla del tenant o, si no hay, la del sistema (`interview` ↔ `interview_invitation`, `body` ↔ `body_text`) |
| `POST /email/send-candidate` | `{message}`; `status` legacy `Entrevista`/`Rechazado` → `pipeline_stage` `interview`/`rejected` |

## Cuotas y funciones premium
Se conservan los `detail` que hoy muestra la UI:

| Situación | Código | `detail` |
|---|---|---|
| Twin o asistente agotados | 403 | `Premium Feature` |
| Comparador no habilitado | 403 | `Función exclusiva Premium.` |
| Emails no habilitados | 403 | `Función Premium.` |
| Reporte de talento no habilitado | 403 | `Función exclusiva para usuarios Premium (Plan $29/mes).` |

## Endpoints retirados (410 Gone)
Todos responden `{"detail": "Endpoint retirado: …"}`, con el motivo:

| Endpoint | Motivo |
|---|---|
| `PATCH /candidates/{id}/analysis` | [[H04_Score_Falsificable]] |
| `POST /chats/save` · `POST /twins/{id}/memory/save` | [[ADR_05_IA_Solo_Backend]] |
| `POST /simulate/chat` | [[H02_IDOR_Endpoints]] |
| `POST /auth/verify-email` · `POST /auth/reset-password-direct` | [[H03_Escalada_Privilegios_y_Reset]] |
