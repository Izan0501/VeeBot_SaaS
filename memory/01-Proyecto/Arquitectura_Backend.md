---
tipo: proyecto
dominio: backend
estado: implementado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-15
tags: [veebot, backend, arquitectura, fastapi]
---

# 🏗️ Arquitectura del backend (`server/`)

> Estructura de la reescritura sobre Supabase ([[ADR_13_Acceso_Datos_Backend]]). Mientras dure la rama conviven los módulos de Mongo: `database.py`, `security.py`, `services.py`, `schemas.py`, `config.py` y `utils.py`. Se borran en el checkpoint 5 ([[Bitacora_refactor-backend-supabase-data-layer]]).

## Capas
| Carpeta | Contenido | Puede importar |
|---|---|---|
| `core/` | `settings`: variables de entorno.<br>`context`: `AuthContext` y `TenantContext`.<br>`db`: pool, `user_tx`, `system_tx` y `set_stage_reason`.<br>`auth`: JWT por JWKS y `get_auth`.<br>`tenancy`: `get_tenant`, `require_writer` y `require_admin`.<br>`errors`: `ServiceError` y traducción de errores de Postgres a HTTP. | Nada del resto |
| `domain/` | Lógica pura sin E/S: `prompts` (plantillas y render), `pdf` (extracción) y `chunking` (ventanas de tokens) | `core` |
| `integrations/` | Clientes externos: `gotrue`, `storage`, `gemini` (gateway de IA), `pinecone_store` y `embeddings` (MiniLM) | `core`, `domain` |
| `repositories/` | SQL explícito por dominio. Cada función recibe la conexión de `user_tx` o `system_tx`. Hoy: `prompts`, `ai_requests`, `quota` y `queues` | `core`, `domain`, `integrations` |
| `routes/` | Endpoints de FastAPI con el [[Contrato_API_Compat]] (desde el checkpoint 3) | Todo lo anterior |
| `workers/` | Consumidores de [[Colas_pgmq]] (checkpoint 4) | Todo lo anterior |
| `tests/` | pytest contra el stack local de Supabase | Todo |

> [!note] Cambio de nombres respecto del plan
> Las carpetas `services/` y `schemas/` del plan pasaron a llamarse `integrations/` y `domain/`, para no chocar con `services.py` y `schemas.py` mientras conviven.

## Reglas
- Todo acceso a datos que inicia un usuario pasa por `user_tx`. `system_tx` se usa solo después de verificar el acceso ([[Integridad_Service_Role]]).
- Los servicios externos lanzan `ServiceError` o una subclase, con un `detail` en español que se puede mostrar al cliente. Los errores de Postgres se traducen en `core/errors.py`.
- No hay secretos en los logs ni en la bóveda, y no se loguean datos personales de candidatos.
- La IA solo se llama desde `integrations/gemini.py`, con la configuración de [[Tabla_Prompt_Templates]]. Cada llamada se registra en [[Tabla_AI_Requests]] mediante `repositories/ai_requests.py`.
- Pinecone solo recibe los IDs y la metadata que define el [[Contrato_Pinecone]].

## Tests
- Se corren con `cd server && venv/bin/python -m pytest`, con `supabase start` activo.
- `tests/conftest.py` toma la URL y las claves de `supabase status` y las fuerza en el proceso, así que nunca apunta a la nube.
- Los usuarios de test se crean con la admin API y se borran al final, junto con sus tenants y sus mensajes de cola.
- `VEEBOT_RUN_MODEL_TESTS=1` habilita los tests que descargan el tokenizer o el modelo de MiniLM.
- Las dependencias de desarrollo están en `requirements-dev.txt`.
