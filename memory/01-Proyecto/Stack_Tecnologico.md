---
tipo: proyecto
dominio: proyecto
estado: vigente
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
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
| `docker-compose.yml` | **Solo backend** (2026-09-16): servicios `server` (uvicorn) y `worker` (`python -m workers`) en `veebot_net`. El frontend salió de Docker: corre en el host con `cd client && npm run dev` |
| `.env` | Único archivo de configuración; **no** se versiona. El usuario eliminó `.env.example` el 2026-09-16: los nombres viven solo en [[Variables_Entorno]] |

## Backend (`server/requirements.txt`, con versiones fijas desde el 2026-09-15)
- **Web:** `fastapi`, `uvicorn`, `python-multipart`, `pydantic`, `pydantic-settings` (🆕, configuración), `email-validator` y `httpx`.
- **Datos:** `psycopg[binary]` + `psycopg-pool`, con RLS por transacción ([[ADR_13_Acceso_Datos_Backend]]). **`pymongo` se retiró** en el checkpoint 5.
- **Auth:** `PyJWT[crypto]` con el JWKS de Supabase ([[ADR_11_Claves_y_JWT]]). **`python-jose`, `passlib` y `bcrypt` se retiraron** ([[ADR_01_Supabase_Auth]]).
- **IA:** `google-genai` (Gemini 2.5 Flash), detrás de `integrations/gemini.py` ([[ADR_05_IA_Solo_Backend]]).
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
