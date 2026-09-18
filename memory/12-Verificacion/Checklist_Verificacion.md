---
tipo: verificacion
dominio: verificacion
estado: verificado-local
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
tags: [veebot, verificacion, pgtap, checklist]
---

# ✅ Checklist de verificación

> Última verificación: **2026-09-15**, después de la revisión post-suspensión, en local con Supabase CLI 2.117.0, PG 17.6 y OrbStack. Rama `fix/db-review-hardening` ([[Ramas_Git]]).

## Revisión post-suspensión (2026-09-15)
- [x] Git:
  - El usuario integró `refactor/db-structure` en `dev` (`0cfba2f`, merge `92fd52d`).
  - Las correcciones de la revisión están en `fix/db-review-hardening`, sin commits del agente.
- [x] Las sentencias de `supabase_migrations.schema_migrations` coinciden con los archivos: la suspensión no dejó migraciones a medias.
- [x] Bóveda: frontmatter completo, 0 enlaces rotos, 0 notas huérfanas, 0 secretos y `.obsidian/*.json` válidos.
- [x] Cada columna de la base está documentada en su nota de tabla (contraste automático).
- [x] Cada política, trigger, función e índice explícito aparece nombrado en la bóveda ([[Inventario_Catalogo]]).
- [x] Fallos encontrados y corregidos en la migración `20260915120000_review_hardening.sql` ([[Bitacora_refactor-db-structure]]):
  - 🔁 R27: columnas de INSERT en candidatos.
  - 🔁 R28: tope de retención del plan.
  - 🔁 R29: sin alta directa de miembros.
  - 🔁 R30: autoría de plantillas.

## Local (Supabase CLI)
- [x] `supabase start` levanta el stack. OrbStack tiende a detenerse solo: ejecutar `orb start` antes. Desde el 2026-09-16 los tres pasos están en `make up` ([[Stack_Tecnologico]]).
- [x] `supabase db reset` aplica las **16 migraciones** sin errores, más `seed.sql` ([[Migraciones_SQL]]).
- [x] `supabase test db`: **77/77 aserciones OK** (001: 43 · 002: 34).
- [x] `supabase db lint`: *No schema errors found* en `extensions`, `platform`, `private` y `public`.
- [x] RLS activa en el 100 %: 27 tablas de `public` y 5 de `platform`.
- [x] Revisión del catálogo en lugar de los advisors:
  - Solo 4 funciones `security definer` en `public`, las previstas: `accept_invitation`, `consume_quota`, `create_organization_tenant`, `get_tenant_branding`.
  - Todas las funciones de `public` y `private` tienen `search_path` fijo.
  - `anon` solo puede ejecutar `get_tenant_branding` y no tiene ningún GRANT de escritura.
  - `authenticated` inserta en `candidates` solo `id, tenant_id, full_name, email, phone, source, pipeline_stage, uploaded_by`, y no tiene INSERT en `tenant_memberships`.
- [ ] **Advisors de Supabase (Splinter) sobre un proyecto en la nube.** Pendiente: requiere enlazar un proyecto. Excepciones esperadas: `get_tenant_branding`, `create_organization_tenant`, `accept_invitation`.
- [x] **Test de comportamiento de las políticas de Storage** (2026-09-15, `server/tests/test_integrations_supabase.py` en `refactor/backend-supabase-data-layer`):
  - En `cvs` solo escribe el backend y solo leen los miembros del tenant.
  - En `tenant-assets` solo sube el owner/admin en su carpeta, sin SVG.
  - Funcionan la URL firmada y la pública ([[Storage_Buckets_y_Politicas]]).

## Backend sobre Supabase (checkpoints 2–5, 2026-09-16)
> `cd server && venv/bin/python -m pytest` con el stack local arriba ([[Arquitectura_Backend]]).

- [x] **81 passed, 1 skipped.** El saltado usa el tokenizer real de MiniLM (`VEEBOT_RUN_MODEL_TESTS=1`).
- [x] Sin servicios externos en los tests: dobles de Gemini, Pinecone, embebedor, SMTP y Lemon Squeezy en `tests/helpers.py`.
- [x] Aislamiento por tenant en cada endpoint: candidato ajeno → 404; viewer sin permisos → 403.
- [x] Cuotas: asistente y twin agotan starter al 4.º uso **sin llegar a la IA**; borrar chats o memoria no las devuelve.
- [x] Ingesta: documento, chunks `pending`, IDs del [[Contrato_Pinecone]] y las dos colas; duplicado por sha256; PDF inválido.
- [x] Workers: `vector_sync` (upsert, borrado por prefijo, reconcile, degradación sin Pinecone), `ai_scoring` (auto-rechazo con motivo, idempotencia, reintento ante 429), `email_outbox` (reintento y no reenvío) y mensaje envenenado abandonado tras 5 intentos.
- [x] Emails: 🔁 [[H18_HTML_Injection_Emails]] verificado con un CV llamado `ana_<script>alert(1)</script>.pdf` y con `<b>` en el formulario de contacto.
- [x] Pagos: 🔁 [[H11_Webhook_Sin_Degradacion]] verificado (firma inválida registrada con 401, payload repetido idempotente, alta a `agency`, expiración de vuelta a `starter`, y falla cerrada sin `tenant_id` o con otra variante).
- [x] Borrado de cuenta: 409 con suscripción viva y purga en el orden obligatorio (suscripciones → tenant → usuario). Ver el bug del checkpoint 5 en [[Bitacora_refactor-backend-supabase-data-layer]].
- [x] **Imagen Docker construida:** `python 3.14.7`, `fastapi 0.136.0`, `psycopg 3.3.5`, `torch 2.11.0+cpu` (1,42 GB). Cierra [[H19_Runtime_Python_Divergente]].
- [x] **E2E con Gemini real** (`uvicorn` + `python -m workers` + PDFs sintéticos, sin Pinecone): onboarding, branding público, upload, scoring real, twin, asistente, versus con caché, export CSV, borrado de candidato con limpieza de Storage y borrado de cuenta.
- [x] **Un solo grupo en OrbStack** (2026-09-16): 14 contenedores con el proyecto `veebot_saas` y `docker compose ls` con un único proyecto ([[Stack_Tecnologico]]).
- [x] **Proveedor de IA por feature** (2026-09-16, migración 17): 17 migraciones desde cero, **90 pasados / 1 salteado** en pytest, 77/77 pgTAP, `db lint` sin errores y E2E real contra el contenedor con scoring en **3,0 s** (score 85) y cero residuos ([[ADR_15_Proveedor_IA_Multi]] · [[Bitacora_feature-ai-multi-provider]]).
- [x] **`GROQ_API_KEY` cargada** (2026-09-16): la key da acceso a 13 modelos y **no** incluye `llama-3.3-70b-versatile`. Se eligió `openai/gpt-oss-120b`, con `json_object` y `json_schema` estricto verificados en vivo (migración 18).
- [x] **Esquema en la nube** (2026-09-17): las 18 migraciones aplicadas en `veebot-saas` (`uwbjwwrrncpnxideqbmd`) con los mismos nombres que los archivos locales. RLS 27/27 y 5/5, 54 políticas, 33 triggers, 137 índices, 4 colas, 5 jobs, 2 buckets y los datos de referencia ([[Entorno_Nube]]).
- [x] **Custom Access Token Hook habilitado y probado** en la nube (2026-09-17): el JWT trae `app_metadata.active_tenant_id` y `tenant_role: owner` ([[Entorno_Nube]]).
- [x] **App conectada a la nube** (2026-09-17): solo `server` y `worker` en Docker, con el stack local apagado. E2E completo contra el proyecto hospedado —onboarding, login, `/auth/me`, upload y **scoring en 9,5 s (score 80)** con el worker consumiendo pgmq en la nube— y **cero residuos** ([[Entorno_Nube]]).
- [x] **Groq en vivo** (2026-09-16): asistente, twin y versus respondieron `succeeded` con `provider = groq`; el versus devolvió JSON válido y su segunda llamada salió de caché. **92 pasados / 1 salteado**, scoring de 2 CVs en 4,0 s y cero residuos ([[Bitacora_feature-ai-multi-provider]]).
- [ ] **E2E completo en una sola corrida.** La cuota gratuita de Gemini se agota (`429 RESOURCE_EXHAUSTED`) a las ~15 llamadas: los últimos pasos se verificaron en corridas distintas.
- [x] Sin residuos después de cada corrida: tenants, usuarios, candidatos, documentos, chunks, análisis, conversaciones, `ai_requests`, comparaciones, emails, entrevistas, suscripciones, webhooks, contactos, colas y objetos de Storage en 0.

## Frontend sin IA en el navegador (Parte C, 2026-09-16)
> `cd client && npm run build` · `npm run dev` ([[Bitacora_refactor-ai-gateway-backend]]).

- [x] **`npm run build` en verde** (2,33 s). La advertencia de chunks > 500 kB es previa.
- [x] 0 referencias a `geminiClient`, `groq`, `VITE_GEMINI` o a las funciones de endpoints retirados en `client/src`.
- [x] `client/src/api/geminiClient.js` eliminado; `groq-sdk` fuera del `package.json`; `client/.env` sin variables.
- [x] Las 4 pantallas llaman al backend: `ImportData` espera por `analyzed_at`, `useDashboard` usa `analyzeChat`, `DigitalTwin` usa `chatWithCandidate` y `Comparator` usa `compareCandidates`.
- [x] Los clientes de API preservan `status` y `detail`, así que la UI distingue el 403 de cuota del error de red.
- [x] `npm run dev` sirve `http://localhost:5173` y los subdominios de tenant (`acme.localhost:5173`). Con el binding por defecto **no** responde `127.0.0.1:5173`.
- [ ] **`npm run lint` en verde.** Falla desde antes de esta rama: 36 archivos usan directivas de un plugin `react-doctor` ausente. En los 7 archivos tocados bajó de 24 a 19 errores. Rama: `fix/eslint-react-doctor-plugin`.
- [ ] **Click-through manual de la UI** contra el backend vivo (lo hace el usuario).

## Spinner de marca y estados de carga (2026-09-17)
> `npm --prefix client run build` · `npm --prefix client run lint` ([[Bitacora_feature-ui-spinner-v]] · [[Frontend_Paginas]]).

- [x] **`npm run build` en verde**: 3.066 módulos en 2,61 s. La advertencia de chunks > 500 kB es previa.
- [x] **Lint sin regresión, medido y no supuesto**: 278 problemas con los cambios y **278 sin ellos**, comparando con `git stash` de por medio. De esos, **153 son el ruido del plugin `react-doctor` ausente** y casi todo el resto es `'m' is defined but never used` repetido en ~80 archivos, porque la config no reconoce `m` usado como `<m.div>`.
- [x] **11/11** archivos que usan `<VeeSpinner>` lo importan; `Loader2` quedó fuera de `ProtectedLayout`.
- [x] Los 3 `animate-spin` restantes en `Settings.jsx` (líneas 272, 402, 441) son los de **botón**: fuera de alcance a propósito.
- [ ] **Revisión visual en claro y oscuro** de los 8 sitios (lo hace el usuario).
- [ ] **Con *Reducir movimiento* activado** en macOS: el spinner debe quedar quieto y legible. Es la **única** animación del proyecto que respeta esa preferencia.
- [ ] El dashboard ya no debe mostrar "No encontramos a nadie" ni ceros mientras la base responde, y la app no debe quedar en blanco al recargar con sesión iniciada.

## Matriz cross-tenant (pgTAP 001)
- [x] B1 no ve ni modifica nada de T1: candidatos, análisis, vista, plantillas, logs de IA y tenant.
- [x] A2 (recruiter) no ve las conversaciones ni los mensajes de A1.
- [x] A3 (viewer) lee el pool, pero no puede crear candidatos.
- [x] Ningún `authenticated` inserta en `candidate_analyses`, `ai_messages`, `usage_counters` ni `candidate_stage_events`.
- [x] No se puede mover `tenant_id` ni alterar `expires_at` con UPDATE (GRANT por columna).
- [x] 🔁 R27: tampoco se puede fijar `expires_at` ni `created_at` al insertar.
- [x] 🔁 R29: un owner no puede dar de alta miembros sin invitación, y `accept_invitation` sigue creando la membership con el rol de la invitación.
- [x] 🔁 R30: `updated_by` de una plantilla queda con el usuario autenticado aunque el cliente envíe otro.
- [x] `anon` no ve candidatos; lee `plans`; obtiene branding de organizaciones pero no de tenants personales.
- [x] Suspender una membresía corta el acceso al instante.
- [x] El signup crea un tenant personal; `signup_intent` organization/invited no lo crea.
- [x] La RPC `create_organization_tenant` funciona y rechaza subdominios reservados.

## Integridad y lógica (pgTAP 002)
- [x] Una FK compuesta cruzada falla **incluso como postgres**.
- [x] CHECK de `storage_path` por carpeta; trigger que valida el tenant de la plantilla de email.
- [x] `consume_quota` en starter: `twin_messages` devuelve true ×3 y luego false; `comparisons` devuelve false; en agency, `comparisons` devuelve true.
- [x] `guard_last_owner` bloquea quitar al último owner y permite la cascada al borrar el tenant.
- [x] Retención: starter recibe `expires_at` y agency no.
- [x] 🔁 R28: starter con 3650 días en settings vence a los 25; con 5, a los 5; agency con 10, a los 10.
- [x] 🔁 R27: un `expires_at` explícito del backend o del ETL se conserva.
- [x] Pipeline: evento `created` y cambio de etapa con `reason = manual`.
- [x] Un solo análisis `is_current` y el histórico se conserva.
- [x] Borrar un candidato encola `delete_prefix`, borra en cascada y audita **sin PII**.
- [x] Borrar un tenant encola `delete_namespace` y no `delete_prefix` (R12); RESTRICT mientras haya suscripción.
- [x] `pending_deletion` sin `deleted_at` falla; los subdominios reservados se rechazan.

## Extremo a extremo con GoTrue real (API local)
> Los ítems con 🔁 se corrieron en la revisión, sobre las 16 migraciones. Los demás son de la primera corrida E2E del mismo día; la revisión no tocó esas partes.

- [x] Signup: tenant personal y JWT con `app_metadata.active_tenant_id` y `tenant_role = owner` (hook).
- [x] 🔁 El JWT viene firmado con **ES256** y trae `kid`, así que el backend podrá verificarlo con el JWKS local.
- [x] REST con token: 1 tenant visible, `v_candidate_list` vacía.
- [x] `rpc/consume_quota` con token de usuario → `42501 permission denied`.
- [x] `POST candidate_analyses` con token de usuario → `42501`.
- [x] `rpc/create_organization_tenant`; al volver a iniciar sesión, los claims apuntan a la organización.
- [x] `anon`: `rpc/get_tenant_branding` OK, `plans` OK, `candidates` → `42501`.
- [x] 🔁 R27 por la Data API: `POST /rest/v1/candidates` con `expires_at` o con `created_at` → 403 (`42501`); con las columnas permitidas → 201 y vence a los 25 días.
- [x] 🔁 R29 por la Data API: `POST /rest/v1/tenant_memberships` → 403 (`42501`).

## Rendimiento (10k candidatos con RLS + 10k de otro tenant)
- [x] `v_candidate_list`, lista completa ordenada por score: **15,1 ms**.
- [x] Top 50 por score: **13,4 ms**.
- [x] Página de 50 por fecha: **13,3 ms**.
- Antes del refinamiento R26 (LATERAL por fila): ~65 ms ([[Vista_Candidate_List]]).

## Inventario aplicado
- **Tablas:** 27 en `public` y 5 en `platform`.
- **Políticas:** 49 en `public` y 5 en Storage.
- **Índices:** 137 (126 en `public` + 11 en `platform`): 74 explícitos, 32 PK y 31 UNIQUE.
- **Triggers y funciones:** 26 triggers; 5 funciones en `public` y 21 en `private`.
- **Operación:** 5 jobs de cron y 4 colas.
- **Datos de referencia:** 2 planes · 10 entitlements · 5 prompts (4 activos) · 3 plantillas del sistema · 11 subdominios reservados · 1 índice vectorial · 2 buckets.

Detalle por nombre: [[Inventario_Catalogo]].

> Corrección de la revisión: el inventario anterior decía "126 índices", pero ese número contaba solo `public`.
