---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-15
tags: [veebot, bitacora, backend]
---

# 📓 Bitácora de `refactor/backend-supabase-data-layer`

> Reescritura de `server/` sobre Supabase según el plan aprobado el 2026-09-15 ([[ADR_13_Acceso_Datos_Backend]] · [[ADR_14_Auth_Proxy_Transitorio]] · [[Contrato_API_Compat]]). Base: `dev` en `2939300`. Historial de la base de datos: [[Bitacora_refactor-db-structure]].

## Checkpoints
| # | Alcance | Estado |
|---|---|---|
| 1 | Revisión de la base de datos (`fix/db-review-hardening`) | ✅ integrada en `dev` |
| 2 | ADRs, `core/` (settings, pool, JWT/JWKS, tenant), integraciones y repositorios transversales | ✅ 2026-09-15 |
| 3 | Auth (proxy), onboarding y candidatos, con el `main.py` nuevo | ⏳ siguiente |
| 4 | IA (twin, asistente, versus) y workers de colas | ⏳ |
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

**Pendiente para el checkpoint 3**
- Rutas de auth (proxy), onboarding y candidatos sobre `core/`, respetando el [[Contrato_API_Compat]].
- Repositorios de tenancy y candidatos, e ingesta de CVs (Storage + documento + chunks + colas).
- `main.py` con lifespan (pool y clientes HTTP) y los endpoints retirados respondiendo 410.
