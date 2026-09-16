---
tipo: bitacora
dominio: git
estado: vigente
rama: feature/ai-multi-provider
actualizado: 2026-09-16
tags: [veebot, bitacora, ia, groq, gemini]
---

# 📓 Bitácora de `feature/ai-multi-provider`

> Sale del pedido del usuario del 2026-09-16: el análisis se clavaba al 20 % por la cuota gratuita de Gemini (20 req/día, medidos) y pidió "la recomendación de otro modelo de IA con mayor permisividad gratuita pero que al mismo tiempo sea potente". Eligió **los dos**: Flash-Lite para desbloquear ya y Groq como proveedor principal con Gemini de fallback. Los números y el razonamiento están en [[ADR_15_Proveedor_IA_Multi]].

> [!warning] La rama todavía no existe
> `git` está bloqueado por la licencia de Xcode (`sudo xcodebuild -license`), así que el trabajo quedó en el árbol de trabajo de `fix/worker-resilience-and-ui`. Al desbloquear: `git switch -c feature/ai-multi-provider` ([[Ramas_Git]]).

## Alcance
| Archivo | Cambio |
|---|---|
| `supabase/migrations/20260916200000_ai_multi_provider.sql` | Columna `provider` en [[Tabla_Prompt_Templates]] y una versión nueva de los 4 prompts activos, cada uno con su proveedor |
| `server/integrations/ai_base.py` (nuevo) | Lo común a los dos gateways: `ChatTurn`, `AiResult`, `AiError`, hash del request, parseo tolerante de JSON y tarifas por modelo |
| `server/integrations/gemini.py` | Pasa a usar la base compartida y re-exporta los nombres anteriores |
| `server/integrations/groq.py` (nuevo) | Gateway de Groq por su API compatible con OpenAI, con el `httpx` compartido del lifespan |
| `server/integrations/ai_router.py` (nuevo) | Elige gateway por `template.provider` y hace el fallback cruzado |
| `server/domain/prompts.py` · `server/repositories/prompts.py` | `PromptTemplate.provider` y su SELECT |
| `server/repositories/ai_requests.py` | Escribe `provider` explícito: el que respondió, no el del template |
| `server/main.py` · `server/api/deps.py` | `app.state.ai` con el router; `get_ai` reemplaza a `get_gemini` |
| `server/core/settings.py` | `GROQ_API_KEY` opcional |
| `server/tests/` | Gateway de Groq, fallback del router y `provider` registrado |

## Decisiones tomadas antes de escribir
- **El scoring no va a Groq.** Es lo contrario de lo que sugiere el nombre "proveedor principal", y el motivo es medible: Groq gratuito tiene 100k tokens/día y un CV cuesta ~2,5k, así que topa en ~40 CVs. El requisito son 100. Flash-Lite no tiene ese tope.
- **Una sola migración, no dos.** El fallback hace seguro activar Groq y Flash-Lite juntos: sin `GROQ_API_KEY` todo cae a Gemini y la app funciona igual.
- **Versión nueva de prompt en vez de UPDATE:** preserva la trazabilidad de qué plantilla produjo cada análisis (FK RESTRICT) e invalida la caché del versus sola.

## 2026-09-16: implementado y verificado ✅

**El ID del modelo estaba mal y lo dijo la API, no la documentación**
La primera versión de la migración activó `gemini-2.5-flash-lite`, que la búsqueda daba como vigente con ~1.000 req/día. Al reiniciar el worker, el log mostró `POST …/gemini-2.5-flash-lite:generateContent → 404`. Probado con una llamada directa:

| Modelo | Resultado |
|---|---|
| `gemini-2.5-flash-lite` | **404 NOT_FOUND** — "no longer available to new users. Please update your code to use `models/gemini-3.5-flash-lite`" |
| `gemini-2.5-flash` | **429** — confirma en vivo el techo de 20 req/día que motivó todo esto |
| `gemini-3.5-flash-lite` | ✅ 200 |
| `gemini-flash-lite-latest` | ✅ 200 (alias flotante) |

Lo engañoso: el modelo retirado **sigue apareciendo en ListModels con `generateContent` entre sus métodos**, así que listar modelos no alcanza para validar un ID; hay que llamarlo. Se eligió el pinneado `gemini-3.5-flash-lite` y no el alias flotante, para que el modelo y su cuota no cambien solos.

**Dos correcciones que salieron de ese fallo**
- **Un 404 ahora activa el fallback** (`FALLBACK_HTTP_STATUS`): "modelo inexistente" es específico del proveedor, así que el otro puede responder igual. Antes el 404 entraba como `failed` y el router no lo reintentaba.
- **Al agotarse los proveedores se propaga el error del preferido**, no el del último. Sin esto, con Groq sin configurar, un fallo real de Gemini se reportaba como "Groq sin configurar" y tapaba la causa.

**Verificación**
- `supabase db reset`: las **17 migraciones + seed** desde cero. Un activo por feature: `cv_scoring` v3 (`google`/`gemini-3.5-flash-lite`), `versus` v2, `digital_twin` v2 y `dashboard_assistant` v2 (`groq`/`llama-3.3-70b-versatile`); el legacy `cv_scoring` v1 quedó etiquetado `groq`. CHECK `provider in ('google','groq')` en su lugar.
- `pytest`: **90 pasados, 1 salteado** (eran 82: +8 del gateway de Groq, el fallback del router y el `provider` registrado).
- `supabase test db`: **77/77 pgTAP**. `supabase db lint`: sin errores de esquema.
- **E2E real contra el contenedor:** onboarding 201 → upload 200 (1/1) → **analizado en 3,0 s**, score 85, rol "Backend Developer" → `ai_requests` con `provider = google`, `model = gemini-3.5-flash-lite`, `succeeded`, 668+138 tokens, 1.360 ms, 1 intento → `DELETE /auth/me` 200. **Cero residuos** en base, Storage y las 4 colas. Es el caso que el usuario reportaba clavado al 20 %.
- El worker loguea el modelo nuevo respondiendo 200 y scoreando en serie (`score 35`, `score 45`, `score 85`).

**Pendiente del usuario**
- **Falta `GROQ_API_KEY` en el `.env`**: hoy las tres features conversacionales caen a Gemini por fallback (funcionan, pero consumen la cuota que se quería liberar). En el `.env` hay una `VITE_GROQ_API_KEY`, que **no se reutilizó**: al ser una variable `VITE_` hay que considerarla comprometida y conviene generar una nueva ([[Variables_Entorno]]).
- `cost_usd` queda en null hasta cargar la tarifa de `gemini-3.5-flash-lite` en `PRICES_PER_MILLION_USD`: se prefirió un costo vacío antes que un precio inventado.

## 2026-09-16 (2): Groq probado en vivo ✅

Con la `GROQ_API_KEY` cargada por el usuario y la rama `feature/ai-multi-provider` ya commiteada (`201cb9f`).

**El modelo de Groq también estaba retirado**
`llama-3.3-70b-versatile` respondió `model_not_found`: la key da acceso a 13 modelos y ninguno es de Meta salvo los `llama-prompt-guard`. **Dos proveedores, dos modelos retirados el mismo día.** Probados los candidatos en vivo, con los dos modos JSON:

| Modelo | `json_object` | `json_schema` estricto | Tokens/llamada |
|---|---|---|---|
| `openai/gpt-oss-120b` | ✅ | ✅ | 506–732 |
| `qwen/qwen3.8-27b` | ✅ | ✅ | **254–269** |
| `openai/gpt-oss-20b` | ✅ | ✅ | ~730 |

Elegido `openai/gpt-oss-120b` (migración 18): el más capaz de la key, 131k de contexto. Cuota real leída de los headers `x-ratelimit-*`: **1.000 requests y 8.000 tokens por ventana**, que corrige el "100k TPD" que venía de la documentación de Llama.

**Bug encontrado y arreglado: el registro del fallo tumbaba al worker**
`psycopg.errors.ForeignKeyViolation: insert or update on table "ai_requests" violates foreign key constraint "ai_requests_tenant_id_fkey"`, en `ai_scoring.py:65`. El handler descarta el mensaje si el tenant no existe **antes** de llamar a la IA, pero entre ese chequeo y `log_failure` el tenant puede borrarse: entonces la excepción sube al runner y el mensaje se reintenta para siempre. `api/ai.py` ya envolvía su `log_failure` en try/except; el worker no. Ahora sí, con test de regresión que reproduce la carrera de forma determinista (un fake que borra el tenant y recién entonces falla).

**Verificación en vivo**
- `pytest`: **92 pasados, 1 salteado**.
- Scoring: **2 CVs en 4,0 s** (Ana 85/high, Beto 30/low) con `gemini-3.5-flash-lite`.
- **Las tres features de Groq contra la API real**, todas `succeeded` con `provider = groq` y `model = openai/gpt-oss-120b`:

| Feature | Entrada | Salida | Razonamiento | Total | Latencia |
|---|---|---|---|---|---|
| `dashboard_assistant` | 236 | 158 | 117 | 511 | 1.112 ms |
| `digital_twin` | 261 | 96 | 77 | 434 | 757 ms |
| `versus` | 553 | 125 | 288 | 966 | 1.342 ms |

- El **versus con modo JSON** devolvió `winner: A` con 3+3 ventajas y un `reason` coherente; la segunda llamada respondió `cached: True` sin consumir IA ni cuota ([[Flujo_Versus_AI]]).
- Los **tokens de razonamiento se separan**: `completion_tokens` de los gpt-oss los incluye, y el gateway los resta de `output_tokens` para que las columnas signifiquen lo mismo que con Gemini.
- `DELETE /auth/me` → 200 y **cero residuos** (0 tenants, 0 usuarios, 0 candidatos, 0 objetos en Storage, 0 mensajes en las 4 colas).

> [!note] El 409 de `DELETE /auth/me` es correcto
> En la primera pasada respondió 409 porque el E2E había insertado una **suscripción activa** para habilitar el versus: el endpoint bloquea el borrado de una cuenta con suscripción viva, por diseño. Se cancela la suscripción y recién entonces responde 200.
