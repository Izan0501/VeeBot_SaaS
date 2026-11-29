---
tipo: operacion
dominio: operacion
estado: implementado
rama: feature/docker-dev-local
actualizado: 2026-11-02
tags: [veebot, docker, desarrollo, postgres]
---

# 🧪 Entorno de desarrollo (Postgres local en Docker)

Backend en contenedores contra una **base Postgres local**. La nube queda para deploy y no se toca: `.env` y `docker-compose.yml` siguen como están ([[Entorno_Nube]]).

| | Desarrollo | Deploy |
|---|---|---|
| Compose | `docker-compose.dev.yml` | `docker-compose.yml` |
| Proyecto de Compose | `veebot_dev` | `veebot_saas` |
| Configuración | `.env.development.local` + lista blanca de `.env` | `.env` completo |
| Postgres | `supabase_db_veebot_saas:5432` (host: `127.0.0.1:54322`) | Supabase en la nube |
| Auth y Storage | GoTrue y Storage locales, vía `supabase_kong_veebot_saas:8000` | Supabase en la nube |

## Por qué el Postgres del stack local y no un `postgres:17` pelado
Las migraciones usan `pgmq`, `pg_cron`, los roles `anon`, `authenticated`, `service_role` y `supabase_auth_admin`, y los esquemas `auth` y `storage`. El backend además delega el login en GoTrue y los archivos en Storage ([[Auth_Hook_y_RPCs]]). Una imagen de Postgres sola no aplica las migraciones ni permite iniciar sesión.

`supabase start` levanta un Postgres 17 en un contenedor de esta máquina, con esas extensiones y los servicios que faltan. Los datos viven en el volumen `supabase_db_veebot_saas`.

## Aislamiento de la nube
El `docker-compose.dev.yml` **no carga `.env` en el contenedor**. Solo entran estas variables:

| Variable | Origen | En desarrollo |
|---|---|---|
| `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWT_ISSUER` | Fijas en el compose | Servicios locales |
| `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | `.env.development.local` | Claves locales de `supabase status` |
| `GEMINI_API_KEY`, `GROQ_API_KEY` | Lista blanca desde `.env` | Las mismas: no guardan estado, pero consumen la misma cuota |
| `HF_HUB_OFFLINE` | Fija en el compose | El modelo de embeddings se lee de la caché del host |

Lo que queda **apagado a propósito**, porque tiene estado compartido o efectos reales:

| Integración | Sin configurar | Motivo |
|---|---|---|
| Pinecone | Sin búsqueda vectorial: los chunks quedan `failed` y el Twin, el asistente y el Comparador usan el texto del CV | `veebot-index` es el índice de deploy |
| Lemon Squeezy | Los pagos responden 503 | Evita checkouts reales desde desarrollo |
| SMTP | Los correos quedan `failed`: no sale ninguno | Evita escribirle a candidatos desde datos de prueba |

Para probar vectores hay que crear un índice propio de desarrollo y agregar `PINECONE_API_KEY` y `PINECONE_INDEX_NAME` al compose de desarrollo. **No** reutilizar `veebot-index`.

## Red y modelo de embeddings
- **Sin bloque `dns`.** El `dns: 8.8.8.8` de `docker-compose.yml` no se copió: en la red donde se probó, un contenedor con ese DNS no resuelve ningún nombre externo. Con el DNS por defecto de OrbStack sí resuelve.
- **Caché del host.** `~/.cache/huggingface` se monta en solo lectura. `/upload` necesita el tokenizer de `sentence-transformers/all-MiniLM-L6-v2` y así no depende de descargarlo. Si la caché no existe, `/upload` responde 500: se genera la primera vez que el backend corre en el host con internet.

> [!bug] Resuelto: corte de TLS saliente de los contenedores (2026-11-02)
> Durante un rato todo HTTPS saliente desde OrbStack falló con `SSL: UNEXPECTED_EOF_WHILE_READING` (el host sí salía). Efecto: el scoring se descartó con `ConnectError` y el CV quedó `extracted`, sin análisis y **sin reintento**. La salida volvió sola, sin causa identificada (no fue el compose, la imagen ni la red de Docker).
>
> Para reanalizar lo que quedó pendiente se reencola el mismo mensaje que genera `/upload`:
> ```sql
> select pgmq.send('ai_scoring', jsonb_build_object('tenant_id', c.tenant_id, 'candidate_id', c.id, 'document_id', d.id))
> from public.candidates c
> join lateral (select id from public.candidate_documents where candidate_id = c.id order by created_at desc limit 1) d on true
> where not exists (select 1 from public.candidate_analyses a where a.candidate_id = c.id and a.is_current);
> ```
> Comprobar la salida: `docker run --rm veebot-backend:dev python -c "import socket,ssl; h='api.groq.com'; print(ssl.create_default_context().wrap_socket(socket.create_connection((h,443),timeout=8),server_hostname=h).version())"` debe imprimir `TLSv1.3`.

## Uso
```bash
supabase start                                   # Postgres, Auth y Storage locales
docker compose -f docker-compose.dev.yml up -d --build
cd client && npm run dev                         # el frontend sigue en el host
```

Para parar:
```bash
docker compose -f docker-compose.dev.yml down    # solo server y worker de desarrollo
supabase stop                                    # el stack local; los datos quedan en el volumen
```

> [!warning] No confundir los dos compose
> `docker compose up` **sin `-f`** usa `docker-compose.yml`, que apunta a la nube. `docker compose down` sin `-f` también baja los contenedores de Supabase local, porque comparten el proyecto `veebot_saas` ([[Stack_Tecnologico]]). Los dos publican el puerto 8000: no pueden correr a la vez.

## `.env.development.local`
No se versiona (ya está en `.gitignore`). Contiene solo `SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` del stack local. Si no existe, se regenera con los valores de `supabase status -o env`.

## Migraciones
`supabase start` con un volumen existente **no aplica** migraciones nuevas. Para aplicar las pendientes sin borrar datos: `supabase migration up --local`. `supabase db reset` sí borra los datos locales.

## Relacionado
[[Entorno_Nube]] · [[Stack_Tecnologico]] · [[Variables_Entorno]] · [[Migraciones_SQL]]
