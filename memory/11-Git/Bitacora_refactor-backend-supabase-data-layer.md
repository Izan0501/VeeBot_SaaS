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
| 5 | Emails (render y envío), pagos (Lemon Squeezy), limpieza de Mongo, Docker y tests E2E | ⏳ |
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

**Pendiente para el checkpoint 5**
- Emails ([[Flujo_Emails]]) con render escapado ([[H18_HTML_Injection_Emails]]), plantillas y `email_outbox`.
- Pagos ([[Lemon_Squeezy]]): checkout, webhook idempotente con degradación ([[H11_Webhook_Sin_Degradacion]]) y portal.
- Limpieza de Mongo (`database.py`, `security.py`, `services.py`, `config.py`, `utils.py`, `routes/`), Dockerfile `python:3.14-slim` y servicio `worker` en compose ([[H19_Runtime_Python_Divergente]]).
- E2E del recorrido completo con Gemini real y `python -m workers`.

> Ya se puede abrir `refactor/ai-gateway-backend` (Parte C): los endpoints de IA que consume el frontend existen ([[Ramas_Git]]).
