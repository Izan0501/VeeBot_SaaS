---
tipo: proyecto
dominio: backend
estado: implementado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
tags: [veebot, backend, arquitectura, fastapi]
---

# 🏗️ Arquitectura del backend (`server/`)

> Estructura de la reescritura sobre Supabase ([[ADR_13_Acceso_Datos_Backend]]). Desde el checkpoint 5 **no queda nada de Mongo**: se borraron `database.py`, `security.py`, `services.py`, `schemas.py`, `config.py`, `utils.py`, `init_db.py` y `routes/` ([[Bitacora_refactor-backend-supabase-data-layer]]).

## Capas
| Carpeta | Contenido | Puede importar |
|---|---|---|
| `core/` | `settings`: variables de entorno.<br>`context`: `AuthContext` y `TenantContext`.<br>`db`: pool, `user_tx`, `system_tx` y `set_stage_reason`.<br>`auth`: JWT por JWKS y `get_auth`.<br>`tenancy`: `get_tenant`, `require_writer` y `require_admin`.<br>`errors`: `ServiceError` y traducción de errores de Postgres a HTTP. | Nada del resto |
| `domain/` | Lógica pura sin E/S: `prompts` (plantillas y render), `pdf` (extracción) y `chunking` (ventanas de tokens) | `core` |
| `integrations/` | Clientes externos: `gotrue`, `storage`, `gemini` (gateway de IA), `pinecone_store` y `embeddings` (MiniLM) | `core`, `domain` |
| `repositories/` | SQL explícito por dominio. Cada función recibe la conexión de `user_tx` o `system_tx`. Hoy: `prompts`, `ai_requests`, `quota`, `queues`, `tenancy`, `candidates`, `analyses`, `conversations`, `comparisons`, `chunks`, `emails` y `billing` | `core`, `domain`, `integrations` |
| `api/` | Endpoints de FastAPI con el [[Contrato_API_Compat]]: `auth`, `onboarding`, `candidates`, `ai`, `emails`, `payments`, `retired` y `deps` (clientes del request) | Todo lo anterior |
| `workers/` | Consumidores de [[Colas_pgmq]]: `runner` (bucle genérico), `vector_sync`, `ai_scoring`, `email_outbox` y `storage_cleanup`. Se ejecutan con `python -m workers [cola]` | Todo lo anterior |
| `scripts/` | Utilidades de un solo uso: `init_pinecone.py` crea el índice según el [[Contrato_Pinecone]] | Todo lo anterior |
| `tests/` | pytest contra el stack local de Supabase | Todo |

> [!note] Cambio de nombres respecto del plan
> Las carpetas `services/` y `schemas/` del plan pasaron a llamarse `integrations/` y `domain/`, para no chocar con `services.py` y `schemas.py` mientras conviven. Por el mismo motivo los endpoints nuevos viven en `api/` y no en `routes/`, que sigue teniendo los de Mongo hasta que se borren en el checkpoint 5.

## `main.py`
- `create_app()` arma la aplicación; el `lifespan` abre el pool de Postgres y un único `httpx.AsyncClient` compartido por [[ADR_14_Auth_Proxy_Transitorio]] (GoTrue) y Storage, y los deja en `app.state`.
- Monta solo los routers nuevos. Los grupos que aún no se reescriben (IA, emails y pagos) **no se montan**: sus rutas vuelven en los checkpoints 4 y 5. Mezclarlas no serviría, porque el token ya es un JWT de Supabase y `security.get_current_user` valida el JWT propio.
- Sin APScheduler: la limpieza la hace el cron de la base ([[Cron_y_Retencion]]).

## Reglas
- Todo acceso a datos que inicia un usuario pasa por `user_tx`. `system_tx` se usa solo después de verificar el acceso ([[Integridad_Service_Role]]).
- Los servicios externos lanzan `ServiceError` o una subclase, con un `detail` en español que se puede mostrar al cliente. Los errores de Postgres se traducen en `core/errors.py`.
- No hay secretos en los logs ni en la bóveda, y no se loguean datos personales de candidatos.
- La IA solo se llama desde `integrations/gemini.py`, con la configuración de [[Tabla_Prompt_Templates]]. Cada llamada se registra en [[Tabla_AI_Requests]] mediante `repositories/ai_requests.py`.
- Pinecone solo recibe los IDs y la metadata que define el [[Contrato_Pinecone]].
- **RAG con doble verificación:** lo que devuelve Pinecone son IDs; el texto siempre se vuelve a leer de Postgres filtrando por `tenant_id` antes de entrar en un prompt ([[Pipeline_Vectorial]]).
- **Degradación sin Pinecone:** si no hay `PINECONE_API_KEY` o índice, la recuperación usa `extracted_text` truncado y la ingesta deja los chunks en `failed` con `sync_error`. Así el entorno local funciona completo sin cuenta de Pinecone.
- **La cuota se consume antes de llamar a la IA** ([[Cuota_Atomica]]): es lo que evita la carrera del paywall ([[H10_Paywall_No_Atomico]]). Un fallo posterior de Gemini no la devuelve, porque no existe un decremento atómico equivalente.

## Tests
- Se corren con `cd server && venv/bin/python -m pytest`, con `supabase start` activo.
- `tests/conftest.py` toma la URL y las claves de `supabase status` y las fuerza en el proceso, así que nunca apunta a la nube.
- Los usuarios de test se crean con la admin API y se borran al final, junto con sus tenants y sus mensajes de cola.
- `VEEBOT_RUN_MODEL_TESTS=1` habilita los tests que descargan el tokenizer o el modelo de MiniLM.
- Las dependencias de desarrollo están en `requirements-dev.txt`.
