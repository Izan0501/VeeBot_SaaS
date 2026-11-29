---
tipo: bitacora
dominio: git
estado: vigente
rama: feature/docker-dev-local
actualizado: 2026-11-02
tags: [veebot, bitacora, docker, desarrollo]
---

# Bitácora — rama `feature/docker-dev-local`

## 2026-11-02 09:40
- **Qué se hizo:** Entorno de desarrollo separado del de deploy. `docker-compose.dev.yml` (proyecto `veebot_dev`) corre `server` y `worker` contra el Postgres del stack local de Supabase, sin credenciales de la nube. Se quitó el bloque `dns` heredado de deploy porque impedía resolver nombres externos, y el tokenizer se monta desde la caché del host.
- **Archivos:** `docker-compose.dev.yml`, `.env.development.local` (no versionado), [[Entorno_Desarrollo]], [[Stack_Tecnologico]], [[Variables_Entorno]], [[MOC_VeeBot]], [[Ramas_Git]]. `docker-compose.yml` y `.env` sin cambios.
- **Verificación:**
  - Stack local: 12 contenedores; 18 migraciones aplicadas, 0 pendientes.
  - Dentro de los contenedores no hay variables de la nube, Pinecone, Lemon ni SMTP.
  - Con cuentas descartables, ya borradas: registro, login, `/auth/me` y `/upload` responden bien; los chunks quedan `failed` sin Pinecone, como se esperaba.
  - CORS acepta `http://localhost:5173`.
  - Scoring y Digital Twin fallaron durante un corte de la salida TLS de los contenedores (`ConnectError`, 502). La salida volvió y el CV pendiente se reencoló: score 45 ([[Entorno_Desarrollo]]).
- **Pendientes:**
  - Repetir la prueba del Digital Twin con la salida ya recuperada.
  - Evaluar en una rama `fix/*`: `ai_scoring` descarta sin reintento los errores de conexión (`RETRYABLE_STATUSES` solo incluye `rate_limited` y `timeout`).
  - Evaluar en una rama `fix/*`: `docker-compose.yml` exige la red externa `supabase_network_veebot_saas`, que solo existe con el stack local arriba, y su `dns: 8.8.8.8` falló en esta red al probarlo con `docker run`.
