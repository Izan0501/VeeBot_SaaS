---
tipo: proyecto
dominio: proyecto
estado: vigente
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, configuracion, seguridad]
---

# 🔐 Variables de entorno (solo nombres)

> [!danger] Esta nota nunca contiene valores
> Solo se registran nombres, ubicación y destino.

## Actuales
| Variable | Archivo | Uso | Destino |
|---|---|---|---|
| `MONGO_URI`, `DB_NAME` | `.env` | pymongo | ❌ Se retiran tras el cutover ([[ETL_Runbook]]) |
| `SECRET_KEY`, `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | `.env` | JWT propio (valor por defecto inseguro en `security.py:18`) | ❌ Se retiran ([[ADR_01_Supabase_Auth]]) |
| `PINECONE_API_KEY`, `PINECONE_INDEX_NAME` | `.env` | Pinecone | ✅ Se mantienen (solo backend) |
| `GEMINI_API_KEY` | `.env` | google-genai (backend) | ✅ Se mantiene (solo backend) |
| `VITE_GEMINI_API_KEY` | `client/.env` | Gemini desde el navegador, **expuesta en el bundle** | ❌ Se retira ([[ADR_05_IA_Solo_Backend]]) |
| `VITE_GROQ_API_KEY` | `.env` | Residuo de Groq | ❌ Se retira |
| `VITE_API_URL` | `client` (opcional) | URL de FastAPI | ✅ Se mantiene |
| `LEMON_API_KEY`, `LEMON_STORE_ID`, `LEMON_VARIANT_ID`, `LEMON_WEBHOOK_SECRET`, `LEMON_API_URL` | `.env` | Pagos | ✅ Se mantienen ([[Lemon_Squeezy]]) |
| `SMTP_EMAIL`, `SMTP_PASSWORD` | `.env` | Gmail SMTP | ⏳ Hasta `feature/email-provider` ([[Flujo_Emails]]) |

## Nuevas (Supabase)
| Variable | Dónde | Nota |
|---|---|---|
| `SUPABASE_URL` | backend + frontend | URL del proyecto |
| `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`) | frontend | Puede ser pública; la seguridad la da RLS |
| `SUPABASE_SECRET_KEY` (`sb_secret_…`) | **solo backend** | Ignora RLS: solo para workers, webhooks y artefactos de IA ([[Integridad_Service_Role]]) |
| `SUPABASE_JWKS_URL` | backend | `https://<ref>.supabase.co/auth/v1/.well-known/jwks.json` ([[ADR_11_Claves_y_JWT]]) |
| `DATABASE_URL` | backend (workers) | Conexión Postgres para `pgmq` y RPC `private.*` ([[Colas_pgmq]]) |

> Las claves legacy `anon` y `service_role` dejan de funcionar a fin de 2026: se usan las nuevas desde el primer día.
