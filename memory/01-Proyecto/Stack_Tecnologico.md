---
tipo: proyecto
dominio: proyecto
estado: vigente
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, stack, infraestructura]
---

# 🧱 Stack tecnológico

## Monorepo
| Carpeta | Contenido |
|---|---|
| `server/` | FastAPI (Docker `python:3.9-slim`, uvicorn en :8000) |
| `client/` | React 19, Vite 7, Tailwind, Framer Motion, Recharts, i18next, React Router 7 (:5173) |
| `supabase/` | 🆕 Configuración del CLI, migraciones y tests pgTAP ([[Migraciones_SQL]]) |
| `memory/` | 🆕 Esta bóveda ([[MOC_VeeBot]]) |
| `docker-compose.yml` | Servicios `server` y `client` en la red `veebot_net` |

## Backend (`server/requirements.txt`)
- **Web:** `fastapi`, `uvicorn`, `python-multipart`, `pydantic`, `email-validator`.
- **Datos (actual):** `pymongo`. Se reemplaza en `refactor/backend-supabase-data-layer` ([[Ramas_Git]]).
- **Auth (actual):** `python-jose`, `passlib` + `bcrypt==4.0.1`. Pasa a Supabase Auth ([[ADR_01_Supabase_Auth]]).
- **IA:** `google-genai` (Gemini 2.5 Flash), ver [[Gemini_Actual]].
- **Vectores:** `pinecone`, `sentence-transformers` (`all-MiniLM-L6-v2`, 384 dimensiones) y `torch` CPU, ver [[Pinecone_Actual]].
- **PDF:** `pypdf` en uso; `pdfplumber` instalado pero sin uso (inf).
- **Otros:** `apscheduler` (limpieza cada 24 h, pasa a [[Cron_y_Retencion]]) y `requests`/`httpx` (Lemon Squeezy).
- **Runtime:** el Dockerfile usa `python:3.9-slim` y el venv local, Python 3.14.4; `requirements.txt` casi no fija versiones ([[H19_Runtime_Python_Divergente]]).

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
- 2026-09-14: Supabase CLI 2.117.0, Docker (OrbStack) y psql 16.15.
- 2026-09-15: Python 3.14.4 (Homebrew y `server/venv`) y `uv` 0.12.1. GoTrue local firma los JWT con ES256 y publica su JWKS en `/auth/v1/.well-known/jwks.json`.
