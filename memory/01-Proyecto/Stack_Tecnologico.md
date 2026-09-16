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
| `server/` | FastAPI (Docker `python:3.9-slim`, uvicorn en :8000). Estructura nueva: [[Arquitectura_Backend]] |
| `client/` | React 19, Vite 7, Tailwind, Framer Motion, Recharts, i18next, React Router 7 (:5173) |
| `supabase/` | Configuración del CLI, migraciones y tests pgTAP ([[Migraciones_SQL]]) |
| `memory/` | Esta bóveda ([[MOC_VeeBot]]) |
| `docker-compose.yml` | Servicios `server` y `client` en la red `veebot_net` |
| `.env` | Único archivo de configuración; **no** se versiona. El usuario eliminó `.env.example` el 2026-09-16: los nombres viven solo en [[Variables_Entorno]] |

## Backend (`server/requirements.txt`, con versiones fijas desde el 2026-09-15)
- **Web:** `fastapi`, `uvicorn`, `python-multipart`, `pydantic`, `pydantic-settings` (🆕, configuración), `email-validator` y `httpx`.
- **Datos:** 🆕 `psycopg[binary]` + `psycopg-pool`, con RLS por transacción ([[ADR_13_Acceso_Datos_Backend]]). `pymongo` sigue hasta el checkpoint 5 ([[Ramas_Git]]).
- **Auth:** 🆕 `PyJWT[crypto]` con el JWKS de Supabase ([[ADR_11_Claves_y_JWT]]). `python-jose`, `passlib` y `bcrypt` siguen hasta el checkpoint 5 ([[ADR_01_Supabase_Auth]]).
- **IA:** `google-genai` (Gemini 2.5 Flash), detrás de `integrations/gemini.py` ([[ADR_05_IA_Solo_Backend]]).
- **Vectores:** `pinecone`, `sentence-transformers` (`all-MiniLM-L6-v2`, 384 dimensiones) y `torch` CPU ([[Contrato_Pinecone]]).
- **PDF:** `pypdf`. `pdfplumber` sigue instalado sin uso (inf) y se retira en el checkpoint 5.
- **Otros:** `apscheduler` (limpieza cada 24 h, reemplazada por [[Cron_y_Retencion]]) y `requests` se retiran en el checkpoint 5.
- **Tests:** 🆕 `pytest` y `pytest-asyncio`, en `requirements-dev.txt`.
- **Runtime:** el Dockerfile sigue en `python:3.9-slim` y el venv local usa Python 3.14.4 ([[H19_Runtime_Python_Divergente]]).

## Frontend
- Cliente HTTP propio con `fetch` (`client/src/api/*`). El token se guarda en `localStorage` y en una cookie de dominio.
- IA en el navegador: `client/src/api/geminiClient.js` con `VITE_GEMINI_API_KEY` → [[ADR_05_IA_Solo_Backend]].
- `groq-sdk` sigue en `client/package.json` aunque ya no se usa (inf).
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
