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
