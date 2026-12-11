---
tipo: proyecto
dominio: proyecto
estado: vigente
rama: feature/docker-dev-local
actualizado: 2026-11-02
tags: [veebot, stack, infraestructura]
---

# 🧱 Stack tecnológico

## Monorepo
| Carpeta | Contenido |
|---|---|
| `server/` | FastAPI (Docker `python:3.14-slim`, sin root, uvicorn en :8000) y los workers de [[Colas_pgmq]]. Estructura: [[Arquitectura_Backend]] |
| `client/` | React 19, Vite 7, Tailwind, Framer Motion, Recharts, i18next, React Router 7 (:5173) |
| `supabase/` | Configuración del CLI, migraciones y tests pgTAP ([[Migraciones_SQL]]) |
| `memory/` | Esta bóveda ([[MOC_VeeBot]]) |
| `docker-compose.yml` | **Solo backend** (2026-09-16): servicios `server` (uvicorn) y `worker` (`python -m workers`). Se unen a la **red del stack de Supabase** (`supabase_network_veebot_saas`, externa), así que llegan a `supabase_kong_veebot_saas:8000` y `supabase_db_veebot_saas:5432` por nombre. Declara `name: veebot_saas`, el **mismo** nombre de proyecto que usa el CLI de Supabase: así OrbStack muestra un solo grupo (ver abajo). **Fija `SUPABASE_JWT_ISSUER`** al que publica GoTrue ([[Variables_Entorno]]). El frontend corre en el host con `cd client && npm run dev` |
| `docker-compose.dev.yml` | **Desarrollo** (2026-11-02): `server` y `worker` en el proyecto `veebot_dev`, contra el Postgres local del stack de Supabase. No carga `.env` ([[Entorno_Desarrollo]]) |
| ~~`Makefile`~~ | ⚠️ **Eliminado por el usuario** (2026-09-17). Ya no existe `make up` ni ningún otro target: el arranque es `orb start` → `supabase start` → `docker compose up -d server worker`. En modo nube solo hacen falta los dos últimos contenedores ([[Entorno_Nube]]) |
| `.env` | Único archivo de configuración; **no** se versiona. El usuario eliminó `.env.example` el 2026-09-16: los nombres viven solo en [[Variables_Entorno]] |

## Un solo grupo en OrbStack (2026-09-16)
Docker Compose **normaliza el nombre de proyecto a minúsculas** y rechaza los que no lo estén (`invalid project name "VeeBot_SaaS": must consist only of lowercase alphanumeric characters, hyphens, and underscores`). El CLI de Supabase no pasa por ese binario: usa el `project_id` de `supabase/config.toml` tal cual y con él etiqueta `com.docker.compose.project` en contenedores **y volúmenes**. Con `project_id = "VeeBot_SaaS"` convivían dos grupos: `VeeBot_SaaS` (los 12 de Supabase) y `veebot_saas` (server y worker).

El único punto de encuentro son las minúsculas: `project_id = "veebot_saas"` + `name: veebot_saas` en el compose → **un grupo de 14 contenedores**.

> [!warning] Consecuencias de compartir el nombre de proyecto
> - `docker compose down` alcanza **también** a los 12 contenedores de Supabase. Los datos se conservan (volúmenes con nombre) y vuelven con `supabase start`. Para parar solo el backend: `make down`.
> - **Nunca** pasar `--remove-orphans`: Compose considera "huérfanos" a los de Supabase porque no están en el `docker-compose.yml`.
> - Renombrar el `project_id` **no** renombra los volúmenes: el CLI crea otros nuevos y vacíos, así que equivale a un `supabase db reset`. Y hay que pararlo **antes** de renombrar, porque el CLI localiza sus contenedores por el `project_id` vigente ([[Bitacora_refactor-ai-gateway-backend]]).

## Backend (`server/requirements.txt`, con versiones fijas desde el 2026-09-15)
- **Web:** `fastapi`, `uvicorn`, `python-multipart`, `pydantic`, `pydantic-settings` (🆕, configuración), `email-validator` y `httpx`.
- **Datos:** `psycopg[binary]` + `psycopg-pool`, con RLS por transacción ([[ADR_13_Acceso_Datos_Backend]]). **`pymongo` se retiró** en el checkpoint 5.
- **Auth:** `PyJWT[crypto]` con el JWKS de Supabase ([[ADR_11_Claves_y_JWT]]). **`python-jose`, `passlib` y `bcrypt` se retiraron** ([[ADR_01_Supabase_Auth]]).
- **IA:** dos proveedores detrás de un router ([[ADR_15_Proveedor_IA_Multi]]): `google-genai` (Gemini 3.5 Flash-Lite) en `integrations/gemini.py` y **Groq** (`openai/gpt-oss-120b`) en `integrations/groq.py`. Groq **no suma dependencia**: su API es compatible con OpenAI y se llama con el `httpx` compartido. El proveedor se elige por feature en [[Tabla_Prompt_Templates]] ([[ADR_05_IA_Solo_Backend]]).
- **Vectores:** `pinecone`, `sentence-transformers` (`all-MiniLM-L6-v2`, 384 dimensiones) y `torch` CPU ([[Contrato_Pinecone]]).
- **PDF:** `pypdf`. **`pdfplumber` se retiró.**
- **Email y pagos:** `smtplib` y `httpx` (no hace falta `requests`). **`apscheduler` se retiró**: la limpieza la hace el cron de la base ([[Cron_y_Retencion]]).
- **Tests:** `pytest` y `pytest-asyncio`, en `requirements-dev.txt`.
- **Runtime:** Dockerfile y venv en Python 3.14, con `requirements.txt` fijo: cierra [[H19_Runtime_Python_Divergente]].

## Frontend
- **Fuera de Docker** (2026-09-16): se levanta con `cd client && npm run dev` en el host. Resuelve la API con `VITE_API_URL` o `http://127.0.0.1:8000`, que es el puerto que publica el contenedor del server. Se eliminaron `client/Dockerfile` y `client/.dockerignore`, y `vite.config.js` ya no necesita `host: true` ni polling del watcher.
- Cliente HTTP propio con `fetch` (`client/src/api/*`). El token se guarda en `localStorage` y en una cookie de dominio.
- **Sin IA en el navegador** (2026-09-16): se eliminó `client/src/api/geminiClient.js` y las cuatro pantallas llaman a los endpoints del backend ([[ADR_05_IA_Solo_Backend]] · [[Bitacora_refactor-ai-gateway-backend]]).
- `groq-sdk` se quitó de `client/package.json`: no lo importaba ningún archivo.
- Multi-tenant por subdominio: `TenantContext.jsx`, `utils/domain.js` y la ruta de handoff `/auth/handoff`.

## Servicios externos
| Servicio | Uso | Nota |
|---|---|---|
| MongoDB Atlas | Base principal (se reemplaza) | [[Mapeo_Mongo_SQL]] |
| Supabase (PG17) | Base objetivo, Auth, Storage, Queues, Cron | [[ADR_10_Esquemas]] |
| Pinecone serverless | Índice vectorial (se mantiene) | [[Contrato_Pinecone]] |
| Google Gemini 2.5 Flash | Scoring, Digital Twin, Versus, asistente | [[Flujo_Scoring]] |
| Lemon Squeezy | Checkout, webhook y portal de cliente | [[Lemon_Squeezy]] |
| Gmail SMTP | Emails transaccionales | [[Flujo_Emails]] |

## Herramientas locales verificadas
- **2026-09-14:** Supabase CLI 2.117.0, Docker (OrbStack) y psql 16.15.
- **2026-09-15:**
  - Python 3.14.4 (Homebrew y `server/venv`) y `uv` 0.12.1.
  - GoTrue local firma los JWT con ES256 y publica su JWKS en `/auth/v1/.well-known/jwks.json`.
  - `psycopg[binary]` 3.3.5 tiene wheel para macOS arm64 con Python 3.14.
