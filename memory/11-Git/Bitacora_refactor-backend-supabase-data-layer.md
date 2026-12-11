---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
tags: [veebot, bitacora, backend]
---

# 📓 Bitácora de `refactor/backend-supabase-data-layer`

> Reescritura de `server/` sobre Supabase según el plan aprobado el 2026-09-15 ([[ADR_13_Acceso_Datos_Backend]] · [[ADR_14_Auth_Proxy_Transitorio]] · [[Contrato_API_Compat]]). Base: `dev` en `2939300`. Historial de la base de datos: [[Bitacora_refactor-db-structure]].

## Checkpoints
| # | Alcance | Estado |
|---|---|---|
| 1 | Revisión de la base de datos (`fix/db-review-hardening`) | ✅ integrada en `dev` |
| 2 | ADRs, `core/` (settings, pool, JWT/JWKS, tenant), integraciones y repositorios transversales | ✅ 2026-09-15 |
| 3 | Auth (proxy), onboarding y candidatos, con el `main.py` nuevo | ✅ 2026-09-16 |
| 4 | IA (twin, asistente, versus) y workers de colas | ✅ 2026-09-16 |
| 5 | Emails (render y envío), pagos (Lemon Squeezy), limpieza de Mongo, Docker y tests E2E | ✅ 2026-09-16 |
| 6 | Frontend en `refactor/ai-gateway-backend` | ⏳ |

## 2026-09-15: arranque
- El usuario integró `fix/db-review-hardening` en `dev` (`f5f5d55`, merge `2939300`).
- `git switch -c refactor/backend-supabase-data-layer` desde `dev`, sin commits.
- Decisiones registradas antes del código: [[ADR_13_Acceso_Datos_Backend]], [[ADR_14_Auth_Proxy_Transitorio]] y [[Contrato_API_Compat]]. También se refinó [[Integridad_Service_Role]].
- Verificado antes de diseñar:
  - GoTrue local acepta la secret key solo en `apikey` para la admin API (200; sin credenciales, 401). Storage funciona igual.
  - `postgres` es miembro de `authenticated` y `service_role`, con `bypassrls`.
  - Los prompts de [[Tabla_Prompt_Templates]] usan marcadores `{variable}` junto a llaves literales de JSON, así que el renderizado reemplaza solo variables conocidas.
  - MiniLM no está en la caché local de Hugging Face y se descarga la primera vez que se usa.
- Secuencia ajustada respecto del plan: `main.py`, el Dockerfile y `docker-compose.yml` cambian en los checkpoints 3 y 5, cuando existan las rutas y los workers nuevos. Hasta entonces, las rutas Mongo siguen intactas.

## 2026-09-15: checkpoint 2 · fundaciones ✅
**Código nuevo en `server/`** ([[Arquitectura_Backend]])
- `core/`:
  - `settings.py`: pydantic-settings con los nombres de [[Variables_Entorno]].
  - `db.py`: pool de psycopg, `user_tx`, `system_tx` y `set_stage_reason` ([[ADR_13_Acceso_Datos_Backend]]).
  - `auth.py`: JWT verificado con el JWKS (caché de 10 min; un `kid` desconocido refresca como máximo cada 30 s).
  - `tenancy.py`: tenant activo validado con RLS, más `require_writer` y `require_admin`.
  - `errors.py`: `ServiceError` y traducción de SQLSTATE a HTTP.
  - `context.py`: `AuthContext` y `TenantContext`.
- `domain/`:
  - `prompts.py`: render que respeta las llaves JSON y no reescanea valores.
  - `pdf.py`: extracción con pypdf, sin caracteres NUL.
  - `chunking.py`: ventanas de 200 tokens con 30 de solapamiento, con offsets.
- `integrations/`:
  - `gotrue.py` y `storage.py`: httpx con la secret key en `apikey`.
  - `gemini.py`: gateway con reintentos, JSON, bloqueos y costo estimado.
  - `pinecone_store.py`: según [[Contrato_Pinecone]].
  - `embeddings.py`: MiniLM con carga perezosa.
- `repositories/`: `prompts.py`, `ai_requests.py`, `quota.py` y `queues.py`.
- `tests/`: `conftest.py` (claves tomadas de `supabase status`; usuarios de GoTrue con limpieza al final) y 6 módulos.
- Configuración: `requirements.txt` con versiones fijas, `requirements-dev.txt`, `pytest.ini`, `.env.example` y `.pytest_cache/` en `.gitignore`.

**Verificación**
- `pytest`: **42 passed, 1 skipped**. El test saltado usa el tokenizer real de MiniLM y pasó aparte con `VEEBOT_RUN_MODEL_TESTS=1`; la primera vez descarga el tokenizer.
- Lo que cubren los tests:
  - JWT:
    - Se rechazan firma alterada, payload alterado, clave ajena, HS256, `none`, token vencido, `aud` o `iss` incorrectos, `role` distinto y falta de `sub`.
    - Funcionan el cooldown de `kid` y la verificación de un token real de GoTrue.
  - `user_tx` y `system_tx`:
    - `user_tx` aplica RLS: la lectura cruzada no ve nada y la escritura cruzada da 42501.
    - `system_tx` deja la conexión limpia (rol `postgres`, sin claims) y registra actor y motivo en el historial de etapas.
  - `get_tenant`: tenant propio 200, ajeno 403, UUID inválido 400. `require_admin` bloquea a un viewer.
  - Errores HTTP: subdominio reservado → 400 con el mensaje propio; alta directa de membresía → 403.
  - GoTrue: signup, login, contraseña incorrecta (401), email duplicado (400), cambio de contraseña y borrado.
  - Storage: comportamiento de las políticas de `cvs` y `tenant-assets`. Cierra el pendiente de [[Checklist_Verificacion]].
  - Cuota: 10 pedidos concurrentes dan exactamente 3 éxitos. Colas: send, read y archive.
  - Gemini (cliente falso):
    - Reintenta 429 y 503, y registra en `ai_requests` tanto el éxito como el fallo.
    - Distingue 429 agotado de un error 400.
    - Acepta JSON envuelto en markdown y rechaza el inválido.
    - Maneja bloqueo, historial y ausencia de cliente.
  - Pinecone (índice falso): IDs del contrato, metadata sin PII, filtro por candidato y borrado por prefijo y por namespace.
  - Los prompts activos usan exactamente las variables esperadas en cada feature.
- Fallo real encontrado y corregido: `repositories/queues.py` usaba la conexión antes de validar el nombre de la cola.

**Ajustes de secuencia**
- Las carpetas `services/` y `schemas/` del plan pasan a llamarse `integrations/` y `domain/`, para no chocar con `services.py` y `schemas.py` mientras conviven.
- El render de emails y el cliente de Lemon Squeezy pasan al checkpoint 5, junto con sus rutas.
- `main.py` cambia en el checkpoint 3; el Dockerfile y `docker-compose.yml`, en el 5 ([[H19_Runtime_Python_Divergente]]).

## 2026-09-16: checkpoint 3 · auth, onboarding y candidatos ✅

**Arranque**
- `.env`: el usuario había cruzado los valores, con la URL de Postgres en `SUPABASE_URL` y la URL HTTP en `DATABASE_URL`. Corregido contra `supabase status`; las dos claves ya eran correctas. Sigue sin versionarse y [[Variables_Entorno]] es la única lista de nombres, porque `.env.example` se eliminó.
- La rama estaba en `90efe5a`, detrás de `dev`: se adelantó con `git merge --ff-only dev` (`47fa552`), sin crear commits.

**Código nuevo en `server/`** ([[Arquitectura_Backend]])
- `api/`: `auth` (proxy de [[ADR_14_Auth_Proxy_Transitorio]]), `onboarding`, `candidates`, `retired` (410) y `deps` (clientes del `lifespan`).
- `domain/`: `compat` (claves y etiquetas legacy del [[Contrato_API_Compat]]) y `scoring` (`fit_tier` y auto-rechazo de [[Flujo_Scoring]]).
- `repositories/`: `tenancy`, `candidates` y `analyses`.
- `main.py`: `create_app()` con `lifespan` (pool + un `httpx.AsyncClient` compartido), CORS desde [[Variables_Entorno]] y sin APScheduler.

**Decisiones tomadas al implementar**
- El plan vigente se resuelve con `system_tx`: `private.tenant_plan_id` **no** es ejecutable por `authenticated` (solo `postgres` y `service_role`), así que `GET /auth/me` lee la cuenta con `user_tx` y el plan aparte, ya con el acceso verificado ([[Integridad_Service_Role]]).
- El onboarding hace **dos** logins: `create_organization_tenant` fija `last_active_tenant_id`, y el hook de claims recién lo ve en el login siguiente ([[Auth_Hook_y_RPCs]]).
- `company_logo_url` del frontend se guarda como `logo_path` (ruta del bucket) y se devuelve como URL pública ([[Storage_Buckets_y_Politicas]]).
- El tokenizer del chunking entra por dependencia (`app.state.tokenizer`): los tests usan uno trivial y no descargan MiniLM.
- Ingesta: Storage primero y una sola transacción después (candidato + documento + chunks + `vector_sync` + `ai_scoring`); si la transacción falla, se borra el objeto, porque sin documento no hay trigger que lo limpie.

**Verificación**
- `pytest`: **58 passed, 1 skipped** (16 casos nuevos de API), con el stack local.
- Cubierto: registro y login legacy, email duplicado (400), contraseña incorrecta (401), `GET /auth/me` con sus claves exactas, `PUT /auth/me` ignorando `role` (H03), branding (422 vacío, 422 color inválido, persistencia), viewer sin permiso (403), cambio de contraseña, borrado de cuenta con el tenant, onboarding con claims de organización y branding público, subdominio reservado sin dejar usuario huérfano, los 6 endpoints retirados en 410, ingesta completa (documento, chunks `pending`, IDs del [[Contrato_Pinecone]], email rescatado del CV y las dos colas), duplicado por sha256, PDF inválido, aislamiento entre tenants (404), borrado individual y masivo con la cola de vectores, `/seed` aplicando umbral y auto-rechazo con motivo, y `/export-csv` con sus cabeceras.
- Sin residuos: usuarios, tenants, candidatos, documentos, chunks, análisis, skills, colas y objetos de Storage quedaron en 0.

**Hallazgos del checkpoint**
- Los emails de test usaban `@veebot.test` y `EmailStr` los rechazaba con 422, porque `.test` es un TLD reservado: ahora se usa `veebot-qa.dev`.
- La limpieza de los tests no alcanzaba los mensajes y objetos de tenants borrados **dentro** del test (5 mensajes y 10 PDFs quedaron colgados en la primera corrida). `cleanup_users` ahora barre además todo lo que apunte a un tenant inexistente; se puede quitar cuando existan los workers del checkpoint 4.

## 2026-09-16: checkpoint 4 · IA y workers ✅

**Código nuevo en `server/`**
- `api/ai.py`: asistente del dashboard ([[Flujo_Asistente_Dashboard]]), Digital Twin ([[Flujo_Digital_Twin]]) y Versus ([[Flujo_Versus_AI]]), más `GET /chats/history`, `DELETE /chat/dashboard` y `GET`/`DELETE` de la memoria del twin.
- `repositories/`: `conversations`, `comparisons` y `chunks`.
- `domain/rag.py`: armado del contexto (fragmentos, pool de candidatos y evidencia por candidato), sin E/S.
- `workers/`: `runner` (bucle con reintentos), `vector_sync`, `ai_scoring` y `__main__` (`python -m workers [cola]`).
- `main.py`: agrega al `lifespan` el gateway de Gemini, Pinecone y el embebedor; monta el router de IA.

**Decisiones tomadas al implementar**
- Los tres flujos comparten el mismo orden: verificar acceso con `user_tx` → cuota → contexto desde Postgres → Gemini → guardar artefactos. La cuota se consume **antes** de llamar a la IA, que es lo que cierra la carrera del paywall ([[H10_Paywall_No_Atomico]]); un fallo posterior no la devuelve, porque no hay decremento atómico.
- El fallo de Gemini se registra en `ai_requests` en una transacción aparte, ya que la del flujo se revierte ([[Tabla_AI_Requests]]).
- Versus: la caché se consulta en los dos órdenes y la respuesta se reorienta al orden que pidió el cliente; la inserción usa `on conflict do nothing` y relee.
- `ai_scoring` distingue errores: `rate_limited` y `timeout` vuelven a la cola; el resto se registra y se descarta, para no girar sobre un CV que nunca va a funcionar.
- Sin Pinecone, el twin usa `extracted_text` y el asistente el listado de [[Vista_Candidate_List]]; los chunks quedan `failed` con `sync_error` y el mensaje se archiva.

**Verificación**
- `pytest`: **69 passed, 1 skipped** (11 casos nuevos), con el stack local y dobles de prueba para Gemini, Pinecone y el embebedor (`tests/helpers.py`).
- Cubierto: contexto del asistente tomado del pool, historial con roles `user`/`ai`, cuota de starter agotada al 4.º mensaje sin llegar a la IA, borrar el chat sin devolver cuota, twin con el CV en el contexto y el turno anterior como historial, twin de otro tenant en 404, borrar la memoria sin devolver cuota, fallo `rate_limited` registrado y sin mensajes huérfanos, Versus con 400 (mismo candidato), 404 (ajeno), 409 (sin análisis) y 403 en starter, caché que no vuelve a llamar a Gemini ni consume cuota y que se reorienta al invertir el orden, `vector_sync` con IDs y metadata del [[Contrato_Pinecone]] sin PII, degradación sin Pinecone, borrado por prefijo desde el trigger, reconcile que borra huérfanos y re-encola lo pendiente, mensaje envenenado abandonado tras 5 intentos, y `ai_scoring` con auto-rechazo, motivo en el historial de etapas, skills deduplicadas e idempotencia.
- Sin residuos: usuarios, tenants, candidatos, chunks, análisis, conversaciones, mensajes, `ai_requests`, comparaciones, colas, suscripciones y objetos de Storage quedaron en 0.

> Ya se puede abrir `refactor/ai-gateway-backend` (Parte C): los endpoints de IA que consume el frontend existen ([[Ramas_Git]]).

## 2026-09-16: checkpoint 5 · emails, pagos, limpieza y Docker ✅

**Código nuevo en `server/`**
- `api/emails.py`: plantillas (GET/POST), envío al candidato, reporte de talento y formulario de contacto ([[Flujo_Emails]]).
- `api/payments.py`: checkout, webhook y portal ([[Lemon_Squeezy]]).
- `domain/email_render.py`: render con `html.escape` en cada valor y asunto sin CR/LF ([[H18_HTML_Injection_Emails]]).
- `integrations/smtp.py` y `integrations/lemon.py`; `repositories/emails.py` y `repositories/billing.py`.
- `workers/email_outbox.py` y `workers/storage_cleanup.py`: ya corren las **cuatro** colas ([[Colas_pgmq]]).
- `scripts/init_pinecone.py` reemplaza a `init_db.py`.

**Limpieza de Mongo (cierra la convivencia)**
- Se borraron `database.py`, `security.py`, `services.py`, `config.py`, `utils.py`, `schemas.py`, `init_db.py` y todo `routes/`. Ningún módulo nuevo los importaba, así que el borrado fue directo.
- `requirements.txt` sin `pymongo`, `python-jose`, `passlib`, `bcrypt`, `apscheduler`, `requests`, `pdfplumber` ni `python-dotenv`.

**Infraestructura (pedido del usuario: frontend fuera de Docker)**
- `docker-compose.yml` queda **solo con backend**: `server` (uvicorn) y `worker` (`python -m workers`), con ancla YAML compartida. Se borraron `client/Dockerfile` y `client/.dockerignore`, y `vite.config.js` perdió `host: true` y el polling del watcher.
- El frontend se levanta en el host con `cd client && npm run dev`; resuelve la API con `VITE_API_URL` o `http://127.0.0.1:8000`, que es el puerto que publica el contenedor.
- **Trampa resuelta:** dentro del contenedor `127.0.0.1` es el propio contenedor. El compose apunta a `host.docker.internal` por defecto y admite `SUPABASE_URL_DOCKER`/`DATABASE_URL_DOCKER` para la nube ([[Variables_Entorno]]).
- Dockerfile en `python:3.14-slim`, sin `build-essential`, con usuario sin privilegios: **cierra [[H19_Runtime_Python_Divergente]]**.

**Decisiones tomadas al implementar**
- El envío es **asíncrono**: la petición deja `email_messages` en `queued` y encola `email_outbox`. Así el cambio de etapa, la entrevista y el registro entran en una sola transacción y un SMTP caído no pierde el email.
- `/contact` no usa `email_messages` (esa tabla exige tenant): guarda en [[Tabla_Contact_Submissions]] y avisa en el momento. Si SMTP falla, el mensaje ya quedó guardado.
- El webhook **falla cerrado**: sin `custom_data.tenant_id`, con otra variante o con un evento no manejado responde `{"status": "ignored"}` y no toca ninguna suscripción. El plan se resuelve comparando el `variant_id` del payload con `LEMON_VARIANT_ID`, porque el seed de [[Tabla_Plans]] tiene `lemon_variant_id` en null.
- El reclamo del outbox (`queued`/`failed` → `sending`) es una sola sentencia: dos workers no envían el mismo email.

**Bug real encontrado por el E2E** (y el más interesante del checkpoint)
- `DELETE /auth/me` fallaba con 409 en cuanto el tenant tenía **cualquier** fila de `subscriptions`, incluso expirada: la FK es `ON DELETE RESTRICT`.
- Primer intento de arreglo (marcar `pending_deletion` y dejar el borrado al cron) **rompió otra cosa**: al borrar el usuario, la membresía cae por CASCADE y `private.guard_last_owner` rechaza que se vaya el último owner de un tenant que sigue existiendo → GoTrue devolvía 5xx y el endpoint, 502.
- Antes de eso descarté por evidencia una hipótesis equivocada: revisé todas las FKs a `auth.users` y ninguna es RESTRICT/NO ACTION.
- **Solución:** el mismo orden que usa `private.purge_pending_tenants()` — suscripciones terminadas → tenant → usuario. Queda como test de regresión en `test_borrar_cuenta_con_suscripciones` y documentado en [[Contrato_API_Compat]] y [[Cron_y_Retencion]].

**Verificación**
- `pytest`: **81 passed, 1 skipped** (11 casos nuevos de emails y pagos, más 2 de borrado de cuenta).
- Cubierto: plantillas del sistema y del tenant, viewer sin permiso (403), escape del nombre de archivo malicioso y del mensaje de contacto, etapa + entrevista + motivo en el historial + encolado, fallback al reclutador sin email del candidato, cuota `emails_sent` (403 en starter), reporte con 409 sin análisis, worker que reintenta y no reenvía lo ya enviado, checkout/portal solo admin, firma inválida registrada con 401, payload repetido idempotente, alta que deja `plan = agency` / `role = Premium`, expiración que vuelve a `starter`/`Free`, y los tres casos de falla cerrada.
- **Imagen Docker construida** (`docker compose build server`, 1,42 GB): dentro corre `python 3.14.7`, `fastapi 0.136.0`, `psycopg 3.3.5` y `torch 2.11.0+cpu`, las mismas versiones que el venv.
- **E2E con Gemini real** (`uvicorn` + `python -m workers` + PDFs sintéticos, sin Pinecone para no escribir en el índice real del usuario): onboarding, branding público, `/auth/me`, upload de 2 CVs, **scoring real** (Ana 70–75 "Alto Potencial", Juan 0–18 "Bajo Potencial"), degradación `failed / pinecone no configurado`, detalle con el CV completo, Digital Twin, asistente, Versus y su caché invertida, export CSV, `ai_requests` con las 5 features en `succeeded`, borrado de candidato con limpieza del objeto por el worker, 409 con suscripción viva y borrado completo tras cancelar.
- **Límite del E2E:** ninguna corrida completó los 15 pasos en un mismo proceso. La cuota gratuita de Gemini se agotó (`429 RESOURCE_EXHAUSTED` verificado con una llamada directa), así que Versus y el borrado final se verificaron en corridas distintas. El camino de Versus con Gemini real pasó en la corrida previa al arreglo del borrado.
- Residuos en 0 tras cada corrida: tenants, usuarios, candidatos, emails, suscripciones, webhooks, contactos, colas y objetos de Storage (solo quedan las 3 plantillas del sistema, que son seed).

**Pendiente para el checkpoint 6 (Parte C)**
- Frontend en `refactor/ai-gateway-backend`: `ImportData`, `useDashboard`, `DigitalTwin` y `Comparator` pasan a los endpoints del backend; se borran `geminiClient.js`, `VITE_GEMINI_API_KEY` y `groq-sdk`.
- Verificación: `npm run build`, lint y el recorrido de B7 desde la UI.
