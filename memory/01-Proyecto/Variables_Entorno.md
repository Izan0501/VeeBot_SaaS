---
tipo: proyecto
dominio: proyecto
estado: vigente
rama: feature/docker-dev-local
actualizado: 2026-11-02
tags: [veebot, configuracion, seguridad]
---

# 🔐 Variables de entorno (solo nombres)

> [!danger] Esta nota nunca contiene valores
> Solo se registran nombres, ubicación y destino. Los valores locales de Supabase salen de `supabase status`.

> [!note] Sin `.env.example` (2026-09-16)
> El usuario lo eliminó: esta nota es la única lista de nombres. `server/core/settings.py` lee el `.env` de la raíz del repositorio.

## Actuales
| Variable | Archivo | Uso | Destino |
|---|---|---|---|
| `MONGO_URI`, `DB_NAME` | `.env` | pymongo | ⏳ Ya **no las lee el backend** (checkpoint 5): quedan solo para el ETL ([[ETL_Runbook]]) |
| `SECRET_KEY`, `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` | `.env` | JWT propio | ✅ **Sin uso**: `security.py` se borró en el checkpoint 5 ([[ADR_01_Supabase_Auth]]). Se pueden quitar del `.env` |
| `PINECONE_API_KEY`, `PINECONE_INDEX_NAME` | `.env` | Pinecone | ✅ Se mantienen (solo backend) |
| `GEMINI_API_KEY` | `.env` | google-genai (backend) | ✅ Se mantiene (solo backend). Scoring en `gemini-3.5-flash-lite` ([[ADR_15_Proveedor_IA_Multi]]) |
| `GROQ_API_KEY` | `.env` | Groq por API compatible con OpenAI (backend) | 🆕 **Opcional**: sin ella, las features con `provider = 'groq'` caen a Gemini por fallback y la app sigue andando |
| `GROQ_API_URL` | `.env` | Base de la API de Groq | No hace falta definirla: por defecto `https://api.groq.com/openai/v1` |
| `VITE_GEMINI_API_KEY` | `client/.env` | Gemini desde el navegador | ✅ **Retirada** el 2026-09-16 en `refactor/ai-gateway-backend` ([[ADR_05_IA_Solo_Backend]]). `client/.env` quedó vacío |
| `VITE_GROQ_API_KEY` | `.env` | Residuo de Groq | ✅ **Sin uso**: ningún archivo del cliente la lee. Se puede quitar del `.env` |

> [!danger] Rotar la clave del navegador
> `VITE_GEMINI_API_KEY` era una variable `VITE_`, así que viajaba **dentro del bundle** a todos los navegadores: hay que asumirla comprometida y rotarla en Google AI Studio, aunque ya no se use. La del backend (`GEMINI_API_KEY`) nunca sale del servidor.
| `VITE_API_URL` | `client` (opcional) | URL de FastAPI | ✅ Se mantiene |
| `LEMON_API_KEY`, `LEMON_STORE_ID`, `LEMON_VARIANT_ID`, `LEMON_WEBHOOK_SECRET`, `LEMON_API_URL` | `.env` | Pagos | ✅ Se mantienen ([[Lemon_Squeezy]]) |
| `SMTP_EMAIL`, `SMTP_PASSWORD` | `.env` | Gmail SMTP | ⏳ Hasta `feature/email-provider` ([[Flujo_Emails]]) |

## Nuevas del backend (`server/core/settings.py`)
| Variable | Obligatoria | Uso |
|---|---|---|
| `SUPABASE_URL` | Sí | Base de Auth, Storage y JWKS |
| `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`) | Sí | Password grant y signup del proxy de auth ([[ADR_14_Auth_Proxy_Transitorio]]); también la usa el frontend |
| `SUPABASE_SECRET_KEY` (`sb_secret_…`) | Sí, **solo backend** | Admin API de Auth y Storage, en el header `apikey` ([[Integridad_Service_Role]]) |
| `DATABASE_URL` | Sí | Pool de psycopg. En la nube: Supavisor en modo transacción ([[ADR_13_Acceso_Datos_Backend]]) |
| `SUPABASE_JWKS_URL`, `SUPABASE_JWT_ISSUER` | No en local, **sí en Docker** | Se derivan de `SUPABASE_URL`, pero los dos valores cumplen funciones distintas: el JWKS se **descarga** (necesita una URL alcanzable) y el issuer solo se **compara** con el claim `iss` del token ([[ADR_11_Claves_y_JWT]]) |
| `DB_POOL_MIN_SIZE`, `DB_POOL_MAX_SIZE` | No | Tamaño del pool (1 y 10 por defecto) |
| `CORS_ORIGINS`, `CORS_ORIGIN_REGEX` | No | Orígenes permitidos; por defecto, los de desarrollo actuales |
| `SUPABASE_URL_DOCKER`, `DATABASE_URL_DOCKER` | No | **Solo para `docker-compose.yml`**: dentro del contenedor `127.0.0.1` es el propio contenedor, así que por defecto apuntan a los servicios de la red de Supabase por nombre (`supabase_kong_veebot_saas:8000` y `supabase_db_veebot_saas:5432`). Se definen para hablar con un proyecto en la nube ([[Stack_Tecnologico]]) |
| `SUPABASE_NETWORK` | No | Nombre de la red externa que crea `supabase start`. Por defecto `supabase_network_veebot_saas`; los nombres derivan del `project_id` de `supabase/config.toml`, **no** de la carpeta ([[Stack_Tecnologico]]) |

> [!note] Desarrollo con Postgres local (2026-11-02)
> `docker-compose.dev.yml` no carga `.env`. Lee `SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` de `.env.development.local` (claves locales, sin versionar) y de `.env` solo `GEMINI_API_KEY` y `GROQ_API_KEY` ([[Entorno_Desarrollo]]).

> [!danger] En Docker hay que fijar `SUPABASE_JWT_ISSUER` (2026-09-16)
> GoTrue firma los tokens con el `iss` de **su** URL externa (`http://127.0.0.1:54321/auth/v1`), pero el contenedor la alcanza por `host.docker.internal`. Si el issuer se deriva de `SUPABASE_URL`, la verificación falla y **`POST /onboarding` responde 502 y todo lo autenticado 401**, aunque la red funcione perfecto.
>
> El `docker-compose.yml` lo fija **por defecto en `http://127.0.0.1:54321/auth/v1`**. Detectado levantando el stack completo; rama `fix/docker-jwt-issuer`.
>
> ⚠️ **Al apuntar a un proyecto en la nube hay que definirlo sí o sí** (`https://<ref>.supabase.co/auth/v1`), junto con `SUPABASE_URL_DOCKER` y `DATABASE_URL_DOCKER`. Si no, el contenedor sigue usando los valores locales del compose y falla igual pero al revés ([[Entorno_Nube]]).

> Las claves legacy `anon` y `service_role` dejan de funcionar a fin de 2026: se usan las nuevas desde el primer día.
