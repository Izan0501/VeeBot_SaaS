---
tipo: proyecto
dominio: proyecto
estado: vigente
rama: refactor/db-structure
actualizado: 2026-09-16
tags: [veebot, backend, fastapi, endpoints]
---

# 🛣️ Backend FastAPI: endpoints, colecciones y tablas destino

> Referencia para `refactor/backend-supabase-data-layer` ([[Ramas_Git]]). ⚠️ marca endpoints con hallazgos abiertos.

## Estado de la reescritura (2026-09-16, checkpoint 5)
> Las tablas de abajo describen el **origen Mongo** de cada endpoint. `server/routes/` y los módulos
> `database.py`, `security.py`, `services.py`, `config.py`, `utils.py` y `schemas.py` **ya no existen**:
> los endpoints viven en `server/api/` ([[Arquitectura_Backend]]).

| Estado | Endpoints |
|---|---|
| ✅ Reescritos sobre Supabase | **Auth y tenant:** `/auth/login`, `/auth/register`, `/auth/me` (GET, PUT, DELETE), `/auth/branding`, `/auth/change-password`, `/onboarding`, `/onboarding/branding/{sub}`.<br>**Candidatos:** `/upload`, `/candidates` (GET, DELETE), `/candidates/{id}` (GET, DELETE), `/export-csv`, `/seed`.<br>**IA:** `/analyze`, `/chats/history`, `DELETE /chat/dashboard`, `/chat/{id}`, `/twins/{id}/memory` (GET, DELETE), `/analyze/compare`.<br>**Emails:** `/settings/templates` (GET, POST), `/email/send-candidate`, `/premium/send-report`, `/contact`.<br>**Pagos:** `/payments/create-checkout`, `/payments/webhook`, `/payments/create-portal` |
| ⛔ 410 Gone | `PATCH /candidates/{id}/analysis`, `/chats/save`, `/twins/{id}/memory/save`, `/simulate/chat`, `/auth/verify-email`, `/auth/reset-password-direct` |

Las cuatro colas (`vector_sync`, `ai_scoring`, `email_outbox`, `storage_cleanup`) corren aparte con `python -m workers` ([[Colas_pgmq]]).

## `server/routes/auth.py`
| Método y ruta | Mongo hoy | Destino Supabase | Hallazgos |
|---|---|---|---|
| POST `/auth/register` | `users` insert | Supabase Auth `signUp` + trigger `handle_new_user` ([[Auth_Hook_y_RPCs]]) | [[ADR_02_Tenant_Obligatorio]] |
| POST `/auth/login` | `users`, `tenants` (subdomain) | Auth `signInWithPassword`; subdominio desde [[Tabla_Tenant_Memberships]] y [[Tabla_Tenants]] | |
| GET `/auth/me` | `users`, `tenants` | [[Tabla_Profiles]], memberships, [[Tabla_Tenant_Branding]], [[Tabla_Tenant_Settings]], plan | |
| PATCH `/auth/branding` | `tenants.branding` o `users.branding` | [[Tabla_Tenant_Branding]] (owner/admin, RLS) | [[H17_Roles_Premium_Inconsistentes]] |
| PUT `/auth/me` | `users` (name, **role**, settings) | `profiles.full_name` + [[Tabla_Tenant_Settings]] | ⚠️ [[H03_Escalada_Privilegios_y_Reset]] |
| PUT `/auth/change-password` | `users.password` | Auth `updateUser` | |
| POST `/auth/verify-email` | `users` (permite enumerar usuarios) | Se elimina: Auth `resetPasswordForEmail` | ⚠️ [[H03_Escalada_Privilegios_y_Reset]] |
| POST `/auth/reset-password-direct` | `users.password` sin autenticación | **Se elimina** | ⚠️ [[H03_Escalada_Privilegios_y_Reset]] |
| DELETE `/auth/me` | `candidates`, `users`, Pinecone | Purgar tenants de los que es único owner y luego borrar `auth.users` ([[Relaciones_y_Cascadas]]) | ⚠️ [[H06_Vectores_Huerfanos]] |

## `server/routes/onboarding.py`
| Método y ruta | Mongo hoy | Destino | Hallazgos |
|---|---|---|---|
| POST `/onboarding` | `tenants` + `users` (tenant_admin) | `signUp` (intent `organization`) + RPC `create_organization_tenant` | [[H13_Subdominios_Reservados]] |
| GET `/onboarding/branding/{subdomain}` | `tenants` (proyección) | RPC `get_tenant_branding` (anon) | |

## `server/routes/candidates.py`
| Método y ruta | Mongo hoy | Destino | Hallazgos |
|---|---|---|---|
| POST `/upload` | `candidates` insert, Pinecone upsert, disco `uploads/` | Storage `cvs` + [[Tabla_Candidatos]] + [[Tabla_Candidate_Documents]] + chunks + colas ([[Pipeline_Vectorial]]) | ⚠️ [[H05_Colision_IDs_Pinecone]] [[H08_Texto_CV_Perdido]] |
| GET `/candidates` | `candidates` | [[Vista_Candidate_List]] | [[H14_Fechas_Sin_Anio]] |
| GET `/candidates/{id}` | `candidates` (`text` nunca existe) | Vista + `extracted_text` (solo backend) | ⚠️ [[H08_Texto_CV_Perdido]] |
| PATCH `/candidates/{id}/analysis` | `candidates` con score enviado por el cliente | **Se elimina**: [[Flujo_Scoring]] en backend | ⚠️ [[H04_Score_Falsificable]] |
| GET `/chats/history` | `chats`, `user_usage` | [[Tabla_AI_Conversations]] (dashboard_assistant) + [[Tabla_AI_Messages]] + [[Tabla_Usage_Counters]] | |
| POST `/chats/save` | `chats`, `user_usage` | **Se elimina**: [[Flujo_Asistente_Dashboard]] | ⚠️ [[H10_Paywall_No_Atomico]] |
| POST `/twins/{id}/memory/save` | `twins_chat`, `user_usage` | **Se elimina**: [[Flujo_Digital_Twin]] | ⚠️ [[H10_Paywall_No_Atomico]] |
| GET `/twins/{id}/memory` | `twins_chat`, `user_usage` | Conversación digital_twin + mensajes + cuota | |
| POST `/chat/{id}` | `twins_chat`, Gemini | [[Flujo_Digital_Twin]] | ⚠️ [[H09_Bug_chat_as_candidate]] |
| DELETE `/twins/{id}/memory` | `twins_chat` | DELETE en [[Tabla_AI_Conversations]] (solo el dueño) | |
| POST `/analyze` | `chats`, `user_usage`, Gemini | [[Flujo_Asistente_Dashboard]] | ⚠️ [[H10_Paywall_No_Atomico]] |
| DELETE `/chat/dashboard` | `chats` | DELETE de la conversación dashboard_assistant propia | |
| DELETE `/candidates/{id}` | `candidates`, `chats`, `twins_chat`, Pinecone | DELETE en candidates (RLS) + cascadas + cola `vector_sync` | ⚠️ [[H06_Vectores_Huerfanos]] |
| DELETE `/candidates` | todo el usuario | DELETE por tenant (owner/admin) + cola | |

## `server/routes/features.py`
| Método y ruta | Mongo hoy | Destino | Hallazgos |
|---|---|---|---|
| GET `/export-csv` | `candidates` | [[Vista_Candidate_List]] | |
| POST `/seed` | `candidates` insert | candidates (`source = demo_seed`) + análisis desde backend | |
| POST `/analyze/compare` | `candidates` por `_id` (sin verificar pertenencia) | [[Flujo_Versus_AI]] | ⚠️ [[H02_IDOR_Endpoints]] |
| POST `/simulate/chat` | `candidates` por `_id` (sin verificar pertenencia) | **Se elimina**, duplica [[Flujo_Digital_Twin]] | ⚠️ [[H02_IDOR_Endpoints]] |

## `server/routes/payments.py`
| Método y ruta | Mongo hoy | Destino | Hallazgos |
|---|---|---|---|
| POST `/payments/create-checkout` | `users` (email, id en custom data) | custom data `{tenant_id, user_id}` | |
| POST `/payments/webhook` | `users.role = Premium`, `customer_id` | [[Tabla_Billing_Webhook_Events]] + [[Tabla_Subscriptions]] ([[Lemon_Squeezy]]) | ⚠️ [[H11_Webhook_Sin_Degradacion]] |
| POST `/payments/create-portal` | `users.customer_id` | `subscriptions.provider_customer_id` | |

## `server/routes/communications.py`
| Método y ruta | Mongo hoy | Destino | Hallazgos |
|---|---|---|---|
| POST `/premium/send-report` | `candidates` por `_id`, SMTP | [[Tabla_Email_Messages]] (plantilla talent_report) | ⚠️ [[H02_IDOR_Endpoints]] [[H18_HTML_Injection_Emails]] |
| GET `/settings/templates` | `users.email_templates` | [[Tabla_Plantillas_Email]] (tenant + sistema) | |
| POST `/settings/templates` | `users.email_templates` | [[Tabla_Plantillas_Email]] (owner/admin) | |
| POST `/email/send-candidate` | `candidates` por `_id`, cambia `status`, SMTP | [[Flujo_Emails]] + `pipeline_stage` | ⚠️ [[H02_IDOR_Endpoints]] [[H18_HTML_Injection_Emails]] |
| POST `/contact` | solo SMTP | [[Tabla_Contact_Submissions]] + email | [[H18_HTML_Injection_Emails]] |

## `server/main.py` y `server/services.py`
- Al arrancar y cada 24 h corre `cleanup_expired_candidates` (25 días). Pasa a [[Cron_y_Retencion]] ([[H12_Retencion_Incompleta]]).
- `services.py`: `process_and_store_cv` ([[Pinecone_Actual]]), `get_ai_score`, `analyze_candidate_with_groq` y `chat_as_candidate` ([[Gemini_Actual]]).
