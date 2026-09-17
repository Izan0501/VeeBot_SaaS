---
tipo: operacion
dominio: operacion
estado: implementado
rama: feature/supabase-cloud-project
actualizado: 2026-09-17
tags: [veebot, supabase, nube, despliegue]
---

# ☁️ Entorno en la nube (Supabase hospedado)

## Identidad del proyecto
| Dato | Valor |
|---|---|
| Nombre | `veebot-saas` |
| Ref | `uwbjwwrrncpnxideqbmd` |
| Organización | `Izan0501's Org` (`uvbihxdptalnqbbqikyl`) |
| Región | `us-east-1` (**no se puede cambiar** sin recrear el proyecto) |
| Postgres | 17.6.1.166 — coincide con `major_version = 17` de `supabase/config.toml` |
| Plan | Free, **$0/mes** (verificado con `get_cost` antes de crearlo) |

El proyecto lo creó el usuario desde el dashboard **a propósito**: la API de creación no acepta ni devuelve la contraseña de la base, que es justo lo que necesita `DATABASE_URL`. Esa contraseña nunca pasa por el agente ni por la bóveda ([[Protocolo_Agente]]).

## Cómo se subió el esquema
Con `apply_migration` del MCP de Supabase: **no hace falta `supabase login` ni la contraseña de la base**. Una llamada por archivo, usando como nombre el **stem exacto** del archivo (`20260914120000_extensions_schemas`, …), para que `supabase_migrations.schema_migrations` remoto quede idéntico a `supabase/migrations/` y un `db push` futuro no reaplique nada ([[Migraciones_SQL]]).

Los applies son **estrictamente secuenciales**: si uno falla hay que detenerse, no seguir con el siguiente.

> [!note] El seed no viaja, y está bien
> `supabase/seed.sql` está vacío a propósito. Los datos de referencia que producción necesita (planes, entitlements, plantillas de email del sistema, prompts, subdominios reservados, índice vectorial) viven en la **migración 15** `20260914121400_reference_data.sql`, así que viajan con el esquema.

## Lo que NO viaja
- Los usuarios de `auth.users` locales → hay que registrarse de nuevo en la nube.
- Los objetos de Storage y cualquier dato de prueba local.
- Los datos de MongoDB: eso es el ETL ([[ETL_Runbook]]).

## Paso obligatorio en el dashboard
> [!danger] Sin el Auth Hook la app queda inutilizable
> `Authentication → Hooks → Custom Access Token` → habilitar → `public.custom_access_token_hook`.
>
> La migración 12 crea la función y sus grants a `supabase_auth_admin`, pero **habilitar el hook es configuración del proyecto**, no SQL. Sin eso los JWT no llevan `active_tenant_id` ni `tenant_role`, y **todo lo autenticado responde 401** ([[Auth_Hook_y_RPCs]]).
>
> No se recomienda `supabase config push` para esto: arrastraría valores locales como `site_url = http://127.0.0.1:3000` y los rate limits de desarrollo.

También conviene ajustar `Authentication → URL Configuration` (`Site URL` y redirects) al frontend real.

## Opciones elegidas al crear el proyecto
| Opción | Elección | Motivo |
|---|---|---|
| Enable Data API | ✅ Sí | Paridad con `[api] enabled = true` del `config.toml`; la RLS y los GRANT están diseñados y testeados para esos roles ([[RLS_Base_y_Grants]]) |
| Automatically expose new tables | ❌ No | Contradice los GRANT explícitos y por columna de la migración 11 y el refinamiento 🔁 R27 |
| Enable automatic RLS | ❌ No | La migración 1 ya crea el event trigger `ensure_rls` con `private.rls_auto_enable()` (🔁 R23), con manejo de errores propio |

⚠️ **Divergencia conocida:** en `config.toml` la línea `auto_expose_new_tables` está comentada, así que **en local cae en `true`** y la nube queda más estricta. Riesgo concreto: una migración futura que cree una tabla en `public` sin GRANT explícito funcionaría en local y fallaría en la nube.

## Variables de entorno (solo nombres)
Cambiar `SUPABASE_URL` y `DATABASE_URL` **no alcanza**, por cómo está armado el `docker-compose.yml`:

| Variable | Valor para la nube |
|---|---|
| `SUPABASE_URL` | `https://<ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` · `SUPABASE_SECRET_KEY` | Dashboard → Settings → API Keys |
| `DATABASE_URL` | Supavisor en **modo transacción** ([[ADR_13_Acceso_Datos_Backend]]) |
| `SUPABASE_URL_DOCKER` · `DATABASE_URL_DOCKER` | **Los mismos valores de la nube** |
| `SUPABASE_JWT_ISSUER` | `https://<ref>.supabase.co/auth/v1` |

- **Sin los `*_DOCKER`** el compose sobrescribe las URLs dentro del contenedor con los nombres de los contenedores locales (`supabase_kong_veebot_saas`, `supabase_db_veebot_saas`): el backend le seguiría hablando a la base local ([[Stack_Tecnologico]]).
- **Sin `SUPABASE_JWT_ISSUER`** el compose lo fija en `http://127.0.0.1:54321/auth/v1`; contra la nube GoTrue firma con otro `iss` y **el onboarding responde 502 y todo lo autenticado 401**. Es el mismo fallo de `fix/docker-jwt-issuer` pero al revés ([[Variables_Entorno]]).

El pool de psycopg ya está listo para Supavisor (`prepare_threshold=None`).

## ¿Hace falta el stack local de Supabase?
Para **correr la app contra la nube, no**: bastan los contenedores `server` y `worker`. Pero sí para trabajar:

| Tarea | Necesita el stack local |
|---|---|
| `pytest` (92 tests) | ✅ Sí — `conftest` se saltea todo sin `supabase status` |
| `supabase test db` (77 pgTAP) | ✅ Sí |
| `supabase db reset` | ✅ Sí |
| App contra la nube | ❌ No |

A favor: `conftest` **fuerza** las variables locales cuando detecta el stack corriendo, así que los tests no se van a la nube por más que el `.env` apunte allá.

> [!danger] Nunca `supabase db reset --linked`
> Eso borra la base de la nube. El `db reset` sin `--linked` es local y seguro.

## Verificación de la subida (2026-09-17)
Las **18 migraciones aplicadas**, en orden, con los mismos nombres que los archivos locales.

| Control | Resultado |
|---|---|
| Tablas con RLS | **27 de 27** en `public`, **5 de 5** en `platform` |
| Políticas RLS | 54 (`public` + `platform` + `storage`) |
| Triggers propios | 33 |
| Índices | **137** (coincide con [[Indices]]) |
| Funciones (`private`, `platform` y las 5 expuestas) | 26 |
| Extensiones | `citext`, `pg_trgm`, `moddatetime` en `extensions`; `pg_cron` 1.6.4 en `pg_catalog`; `pgmq` 1.5.1 en su esquema |
| Colas pgmq | las 4: `vector_sync`, `ai_scoring`, `email_outbox`, `storage_cleanup` |
| Jobs de cron | los 5, con sus horarios ([[Cron_y_Retencion]]) |
| Buckets | `cvs` (privado) y `tenant-assets` (público) |
| Datos de referencia | 2 planes · 10 entitlements · 11 subdominios reservados · `veebot-index` (384d) · 3 plantillas del sistema |
| Prompts activos | `cv_scoring` = google/`gemini-3.5-flash-lite` v3 · twin, asistente y versus = groq/`openai/gpt-oss-120b` v3 |
| 🔁 R27 / R29 / R30 | INSERT de `authenticated` en `candidates` limitado a **8 columnas** y **sin permiso a nivel tabla**; `admins_insert_tenant_memberships` inexistente; trigger de autoría presente |

### Advisors: qué es real y qué es ruido
| Advisor | Lectura |
|---|---|
| `rls_enabled_no_policy` (INFO, 5 tablas de `platform`) | **Por diseño**: RLS activa sin políticas, solo `service_role` entra y la ignora ([[RLS_Base_y_Grants]]) |
| `anon/authenticated_security_definer_function_executable` (WARN, 4) | **Intencional**: `get_tenant_branding` es el branding público por subdominio, y `create_organization_tenant` / `accept_invitation` son las RPC que 🔁 R29 convirtió en el único camino para crear membresías |
| `multiple_permissive_policies` en `tenant_memberships` DELETE | **Intencional**: un miembro puede irse y un admin puede removerlo; `guard_last_owner` protege al último owner ([[RLS_Matriz]]) |
| `unused_index` (67) | **Ruido**: base recién creada, nunca se consultó |
| `unindexed_foreign_keys` (INFO, 1) | ⚠️ **Hallazgo real**: `candidate_analyses_document_fk` es `(tenant_id, document_id, candidate_id)` y el índice `candidate_analyses_document_idx` solo cubre `(tenant_id, document_id)`. Mismo hueco en local. Se anotó como rama aparte en [[Ramas_Git]] |

> [!note] El pgTAP no corrió contra la nube
> `supabase test db` es local. Las 77 aserciones se verificaron en local el 2026-09-16; en la nube se comprobó el catálogo resultante, que es lo que corresponde sin crear datos de prueba en un proyecto nuevo.

## Conexión verificada de punta a punta (2026-09-17)

### Decisiones finales del `.env`
| Variable | Resolución |
|---|---|
| `SUPABASE_URL` · `SUPABASE_URL_DOCKER` | URL de la nube |
| `SUPABASE_PUBLISHABLE_KEY` · `SUPABASE_SECRET_KEY` | claves nuevas (`sb_publishable_` / `sb_secret_`) |
| `DATABASE_URL` | **Transaction pooler, puerto 6543**, usuario `postgres.<ref>` |
| `DATABASE_URL_DOCKER` | **`${DATABASE_URL}`** — Compose interpola auto-referencias dentro del `.env` (verificado), así que hay **una sola fuente de verdad** y la contraseña se pega una sola vez |
| `SUPABASE_JWT_ISSUER` | `https://<ref>.supabase.co/auth/v1` |
| `SUPABASE_JWKS_URL` | no se define: `settings.jwks_url` la deriva |

> [!note] `DATABASE_URL_DOCKER=${DATABASE_URL}` vale **solo en modo nube**
> En modo Docker local el contenedor necesita la URL por nombre de contenedor (`supabase_db_veebot_saas:5432`), que **no** es la del host (`127.0.0.1:54322`). Queda un comentario en el `.env` avisándolo.

> [!tip] Contraseñas en la URL de conexión
> Postgres remite a RFC 3986 §2.1: el **guion no se codifica** (es `unreserved`). Sí hay que percent-encodear `@`→`%40`, `:`→`%3A`, `/`→`%2F`, `?`→`%3F`, `#`→`%23`, `%`→`%25` y el espacio→`%20`. Y dos trampas propias del `.env`: un **`$`** lo interpolaría Compose (hay que duplicarlo, `$$`) y un **`#`** sin comillas arranca un comentario y trunca el valor.

### Evidencia
| Control | Resultado |
|---|---|
| Base (psycopg contra el pooler) | ✅ `postgres` en PostgreSQL 17.6 · 32 tablas · 18 migraciones · 4 prompts activos |
| `iss` de GoTrue vs. el configurado | ✅ idénticos; JWKS responde 200. El aviso de `warn_if_issuer_mismatch` **no** se disparó |
| Contenedores | ✅ solo `server` y `worker`, 0 reinicios, apuntando al pooler (interpolación resuelta dentro del contenedor) |
| `GET /openapi.json` | ✅ 200 con 32 endpoints |
| **Auth Hook** | ✅ el JWT trae `app_metadata.active_tenant_id` y `tenant_role: owner` |
| E2E | onboarding 201 → login 200 → `/auth/me` 200 → upload 1/1 → **scoring en 9,5 s, score 80** (`gemini-3.5-flash-lite`, 775 tokens, 1.849 ms) → `DELETE /auth/me` 200 |
| Residuos | ✅ **0 antes y 0 después** (tenants, usuarios, candidatos, objetos de Storage y las 4 colas) |

El scoring prueba lo más propenso a fallar en la nube: **Storage, pgmq y el worker** consumiendo la cola y escribiendo `ai_requests` a través del pooler.

> [!warning] El primer `curl` tras `up` puede dar reset
> El server ahora descarga el JWKS por internet, así que tarda más en quedar listo que en local. Un `Connection reset by peer` inmediato es arranque en curso, no un fallo: conviene reintentar (`curl --retry-all-errors`).

## Relacionado
[[Migraciones_SQL]] · [[Variables_Entorno]] · [[Stack_Tecnologico]] · [[Auth_Hook_y_RPCs]] · [[RLS_Base_y_Grants]] · [[Checklist_Verificacion]] · [[ADR_13_Acceso_Datos_Backend]]
