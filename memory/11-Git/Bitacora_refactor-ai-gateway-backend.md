---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/ai-gateway-backend
actualizado: 2026-09-16
tags: [veebot, bitacora, frontend, ia]
---

# 📓 Bitácora de `refactor/ai-gateway-backend`

> Parte C del plan: el frontend deja de llamar a Gemini desde el navegador y pasa a usar los endpoints del backend ([[ADR_05_IA_Solo_Backend]] · [[Contrato_API_Compat]]). Es lo único que queda de la migración. Historial del backend: [[Bitacora_refactor-backend-supabase-data-layer]].

## Base
- Rama creada por el usuario en el tip de `dev` del checkpoint 4 (`5286102`) y adelantada con `git merge --ff-only dev` a `f7c72a8`, que ya trae los checkpoints 3–5 del backend. Sin commits del agente.
- El backend expone las cuatro features de IA y responde con las mismas claves que hoy consume el frontend, así que el cambio es de origen de datos, no de forma.

## Alcance
| Archivo | Hoy | Después |
|---|---|---|
| `pages/ImportData.jsx` | `upload` → `analyzeCVWithGemini` en el navegador → `saveAnalysis` (PATCH) | `upload` y luego refresco de `candidatesAPI.getAll()` hasta que el candidato tenga `analyzed_at`: el scoring lo hace el worker `ai_scoring` |
| `hooks/useDashboard.jsx` | `dashboardChatWithGemini` + `saveDashboardMessage` | `featuresAPI.analyzeChat(query)` → `{response, usage_count}` |
| `pages/DigitalTwin.jsx` | `getById` (texto del CV) + `digitalTwinChatWithGemini` + `saveTwinMemory` | `candidatesAPI.chatWithCandidate(id, texto)` → `{response, candidate, user_turn_count}`; el RAG lo arma el backend |
| `pages/Comparator.jsx` | `compareWithGemini` con los datos del listado | `featuresAPI.compareCandidates(a, b)` → `{winner, reason, advantage_a, advantage_b, verdict}` (+ `cached`) |
| `api/geminiClient.js` | Cliente de Gemini en el navegador | **Se elimina** |
| `api/candidates.js` · `api/features.js` · `api/auth.js` | Incluyen funciones de endpoints retirados | Se quitan `saveAnalysis`, `saveTwinMemory`, `saveDashboardMessage`, `simulateChat`, `verifyEmail`, `resetPasswordDirect` y el `getHistory` muerto |
| `package.json` · `client/.env` | `groq-sdk` y `VITE_GEMINI_API_KEY` | Se retiran: la clave deja de viajar en el bundle ([[Variables_Entorno]]) |

## Decisiones tomadas antes de escribir
- **El polling del import espera `analyzed_at`, no `score > 0`.** Un score de 0 es válido (CHECK 0–100) y el E2E del checkpoint 5 lo demostró con un CV flojo: usar `score > 0` deja la UI colgada. `analyzed_at` es una de las claves nuevas del [[Contrato_API_Compat]].
- **Los límites de uso los reporta el backend.** `usage_count` y `user_turn_count` salen de `usage_counters`, así que la UI deja de contar mensajes y no se puede saltear el paywall borrando el chat ([[H10_Paywall_No_Atomico]]).
- **`isPremium` sigue derivándose de `user.role`** (`Premium`/`Free`, que el backend calcula desde el plan). Pasar la UI a `entitlements` es de `feature/plan-entitlements-ui` ([[H17_Roles_Premium_Inconsistentes]]), fuera del alcance de esta rama.
- **Sin fallbacks al navegador:** si el backend responde 403 por cuota o 409 por falta de análisis, la UI muestra el mensaje y no intenta llamar a la IA por su cuenta.

## 2026-09-16: Parte C ✅

**Cambios**
- `pages/ImportData.jsx`: el `handleUpload` ya no analiza ni guarda; sube, avisa de duplicados y errores por archivo, y espera el scoring refrescando `getAll()` cada 3 s (tope de 3 min). Si al vencer el plazo falta alguno, lo dice en vez de colgarse.
- `hooks/useDashboard.jsx`: una sola llamada a `featuresAPI.analyzeChat`; `usage_count` viene del backend.
- `pages/DigitalTwin.jsx`: `candidatesAPI.chatWithCandidate`; se eliminaron el `getById` del CV y el armado del historial, que ahora hace el backend. `messages` salió de las dependencias del `useCallback`.
- `pages/Comparator.jsx`: `featuresAPI.compareCandidates`, con avisos distintos para 403 (cuota), 409 (sin análisis) y 404, y mención de la caché.
- `api/features.js` y `api/candidates.js` reescritos con un `parseOrThrow` común que **preserva `status` y `detail`**. Sin eso el paywall del dashboard nunca se mostraba: `analyzeChat` lanzaba `Error en IA` y se comía el `detail` `Premium Feature`.
- `api/auth.js` sin `verifyEmail` ni `resetPasswordDirect`; `api/candidates.js` sin `saveAnalysis`, `saveTwinMemory` ni el `getHistory` muerto; `api/features.js` sin `saveDashboardMessage` ni `simulateChat`. Ninguna pantalla los usaba.
- Eliminados `client/src/api/geminiClient.js`, `groq-sdk` del `package.json` y `VITE_GEMINI_API_KEY` del `client/.env`, que quedó vacío.

**Verificación**
- `npm run build`: ✅ **built in 2.33s**. La advertencia de chunks > 500 kB es previa y no la introdujo esta rama.
- Sin referencias colgadas: 0 menciones de `geminiClient`, `groq`, `VITE_GEMINI` o de las funciones retiradas en todo `client/src`.
- `npm run dev` levanta Vite 7.3.3. Responden `http://localhost:5173` y los subdominios de tenant (`http://acme.localhost:5173`); **no** responde `http://127.0.0.1:5173`, porque sin `host: true` Vite escucha solo en `[::1]`. Queda anotado en `vite.config.js` con la alternativa (`npm run dev -- --host 127.0.0.1`).
- `npm run lint` **ya fallaba antes de esta rama**: 36 archivos traen directivas `eslint-disable` de un plugin `react-doctor` que no está en `eslint.config.js` ni en `package.json`, y ESLint lo reporta como error. Medido sobre los 7 archivos que toqué: `HEAD` daba 24 errores y ahora dan 19, todos de esa familia más `no-unused-vars` previos. Se abre `fix/eslint-react-doctor-plugin` ([[Ramas_Git]]).

**Pendiente de producto (no de código)**
- Rotar la `VITE_GEMINI_API_KEY`: al ser una variable `VITE_` viajó en el bundle, así que hay que considerarla comprometida aunque ya no se use ([[Variables_Entorno]]).
- Recorrido manual por la UI contra el backend vivo (`uvicorn` + `python -m workers`): el contrato está cubierto por los 81 tests del backend y el E2E, pero el click-through lo hace el usuario.

## 2026-09-16: un solo grupo en OrbStack

**El diagnóstico (con evidencia)**
El `docker-compose.yml` ya declaraba `name: VeeBot_SaaS` para coincidir con el CLI de Supabase, pero **era inerte**: Compose normaliza el nombre de proyecto a minúsculas, y si se lo fuerza lo rechaza (`docker compose -p VeeBot_SaaS config` → `invalid project name "VeeBot_SaaS": must consist only of lowercase alphanumeric characters, hyphens, and underscores`; Compose v5.1.2 / Docker 29.4.0). El CLI de Supabase no pasa por ese binario: toma `project_id` de `supabase/config.toml` tal cual y con él etiqueta `com.docker.compose.project` en contenedores **y volúmenes**. De ahí los dos grupos: `VeeBot_SaaS` (12 contenedores de Supabase) y `veebot_saas` (`server` y `worker`).

**La decisión**
El único punto de encuentro es el minúsculas, así que se cambió el `project_id` a `veebot_saas`. Renombrarlo **no** renombra los volúmenes: el CLI crea otros nuevos y vacíos, o sea que el cambio equivale a un `supabase db reset`. El usuario eligió **empezar limpio** (había 1 tenant, 1 usuario, 1 candidato, 1 documento y 1 objeto en Storage, todo de pruebas). Los volúmenes viejos (`supabase_db_VeeBot_SaaS`, `supabase_storage_VeeBot_SaaS`, `supabase_edge_runtime_VeeBot_SaaS`) quedan en disco hasta que el usuario los borre.

**Orden obligatorio:** parar Supabase **antes** de renombrar. El CLI localiza sus contenedores por el `project_id` vigente; si se renombra con el stack en pie, deja de verlos y hay que borrarlos a mano.

**Cambios**
- `supabase/config.toml`: `project_id = "veebot_saas"`.
- `docker-compose.yml`: `name: veebot_saas`, `supabase_kong_veebot_saas:8000`, `supabase_db_veebot_saas:5432` y `supabase_network_veebot_saas`. Se quitó la red `veebot_net`, que era redundante: `server` y `worker` se resuelven por nombre de servicio dentro de la red de Supabase.
- `Makefile` (nuevo): `make up` levanta OrbStack, Supabase y el backend; `make down` para **solo** el backend; `make stop` para todo; más `front`, `logs`, `test` y `status`.
- `supabase start` creó los 12 contenedores nuevos y aplicó las **17 migraciones + `seed.sql`** sobre volúmenes vacíos, así que no hizo falta un `supabase db reset` aparte.

**Verificación**
- **Un solo grupo:** `docker ps` agrupado por `com.docker.compose.project` → **14 contenedores, todos `veebot_saas`** (12 de Supabase + `server` + `worker`), y `docker compose ls` lista un único proyecto. Cero contenedores y cero redes con el nombre viejo.
- El `.env` **no** necesitó cambios: `SUPABASE_URL`, `DATABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` siguen coincidiendo con lo que publica `supabase status`, porque las claves locales del CLI no dependen del `project_id`.
- **El backend resuelve por los nombres nuevos:** en el arranque, `GET http://supabase_kong_veebot_saas:8000/auth/v1/.well-known/openid-configuration` → 200, y el aviso de issuer de `main.py` no se disparó.
- `GET /openapi.json` → 200 con **32 endpoints**; el worker loguea `Escuchando colas: vector_sync, ai_scoring, email_outbox, storage_cleanup`.
- **E2E contra el contenedor:** `POST /onboarding` → 201, `POST /auth/login` → 200 con `subdomain`, `GET /auth/me` → 200 (nombre correcto, `role: Free`, `plan: starter`) y `DELETE /auth/me` → 200.
- `pytest` en el host: **82 pasados, 1 salteado** en 15,3 s.

> [!note] Rareza del daemon (OrbStack + Docker 29.4.0)
> `docker rm` solo aceptó el **ID completo de 64 caracteres**: con el nombre en mayúsculas o con el ID corto respondía `Error response from daemon: page not found`. Y `docker ps -a --no-trunc --format '{{.ID}}'` **igual devuelve el ID corto**, así que el completo sale de `docker inspect --format '{{.Id}}'`.

**Pendiente del usuario:** los tres volúmenes viejos siguen en disco (base, Storage y edge runtime). Para recuperar el espacio: `docker volume rm supabase_db_VeeBot_SaaS supabase_storage_VeeBot_SaaS supabase_edge_runtime_VeeBot_SaaS`.
