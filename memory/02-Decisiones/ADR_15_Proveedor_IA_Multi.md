---
tipo: adr
dominio: ia
estado: implementado
confirmado_por_usuario: 2026-09-16
rama: feature/ai-multi-provider
actualizado: 2026-09-16
tags: [veebot, adr, ia, gemini, groq, cuotas]
---

# ADR-15 · Proveedor de IA por feature, con fallback

## Contexto
- El análisis de CVs se clavaba al 20 % y no era un bug de código: era la **cuota gratuita de Gemini**. Medido el 2026-09-16, `GenerateRequestsPerDayPerProjectPerModel-FreeTier` = **20 requests por día** para `gemini-2.5-flash`. Ningún backoff arregla un techo diario ([[Planes_y_Limites]]).
- El requisito de producto es **leer al menos 100 CVs de entrada**, o sea 100 llamadas de scoring en una sola tanda.
- [[Tabla_Prompt_Templates]] ya fijaba el `model` por feature, pero no el proveedor: `integrations/gemini.py` era la única salida a la IA ([[ADR_05_IA_Solo_Backend]]).
- El seed ya traía `cv_scoring` v1 con `llama-3.3-70b-versatile` (inactivo, legacy del ETL): la app con Mongo ya usaba Groq. Ese modelo **hoy está retirado** (ver abajo); la fila queda como historia del ETL.

## Cuotas gratuitas comparadas (verificadas el 2026-09-16)
| Modelo | RPD | RPM | Techo de tokens | CVs/día reales |
|---|---|---|---|---|
| `gemini-2.5-flash` | **20** | 15 | 250k TPM | 20 |
| `gemini-3.5-flash-lite` | ~1.000 | 15 | 250k TPM, sin tope diario publicado | ~1.000 |
| `openai/gpt-oss-120b` (Groq) | 1.000 | — | **8.000 TPM** (medido) | **~3 por minuto** |

> [!warning] El ID del modelo se verifica contra la API, no contra la documentación
> `gemini-2.5-flash-lite` **está retirado**: `generateContent` responde `404 NOT_FOUND — no longer available to new users. Please update your code to use models/gemini-3.5-flash-lite`, y aun así **sigue apareciendo en ListModels con `generateContent` entre sus métodos**. Se eligió el ID pinneado `gemini-3.5-flash-lite` y no el alias flotante `gemini-flash-lite-latest` (los dos responden 200) para que el modelo y su cuota no cambien solos.
>
> En la misma prueba `gemini-2.5-flash` respondió **429**, que confirma en vivo el techo de 20 req/día.

> [!danger] Le pasó lo mismo al modelo de Groq (2026-09-16)
> `llama-3.3-70b-versatile` **tampoco existe más**: `model_not_found`. La key solo tiene acceso a 13 modelos y ninguno es de Meta salvo los `llama-prompt-guard`. El nombre venía del seed de la app con Mongo, de cuando sí existía. **Dos proveedores, dos modelos retirados el mismo día: el ID de modelo se valida llamándolo, nunca leyendo la documentación ni el código viejo.**
>
> Cuota real de la key, leída de los headers `x-ratelimit-*`: **1.000 requests** y **8.000 tokens** por ventana (resets medidos: ~5m45s para requests, ~7,6s para tokens). Groq **no publica un TPD** en los headers, así que el "100k tokens/día" que figuraba acá venía de la documentación de Llama y no aplica. La conclusión de fondo no cambia: con 8.000 TPM y ~2,5k tokens por CV son ~3 CVs por minuto, así que **el scoring masivo sigue siendo de Gemini**.

## Elección del modelo de Groq (probado en vivo el 2026-09-16)
| Modelo | `json_object` | `json_schema` estricto | Tokens por llamada | Notas |
|---|---|---|---|---|
| `openai/gpt-oss-120b` | ✅ | ✅ | 506–732 | **Elegido**: el más capaz de la key, 131k de contexto |
| `qwen/qwen3.8-27b` | ✅ | ✅ | **254–269** | 3× más eficiente, sin tokens de razonamiento |
| `openai/gpt-oss-20b` | ✅ | ✅ | ~730 | Descartado: gasta más que el 120b siendo más chico |

Los gpt-oss **sí** soportan `json_schema` estricto, a diferencia de Llama. Aun así el gateway sigue usando `json_object`: los esquemas guardados en [[Tabla_Prompt_Templates]] no traen `additionalProperties: false`, que el modo estricto exige. Queda como mejora futura; el `json_object` con el prompt que nombra las claves se verificó en vivo y devolvió las cinco claves exactas del versus.

Un CV de 6.000 caracteres más el prompt de la rúbrica son unos 2,5k tokens, así que en Groq el techo que manda es el de **tokens por día**, no el de requests: 100k / 2,5k ≈ 40 CVs. Groq **no** alcanza para los 100 CVs; Flash-Lite sí.

## Decisión (confirmada por el usuario)
1. [[Tabla_Prompt_Templates]] gana una columna **`provider`** (`google` o `groq`), así que el proveedor se elige **por feature con un UPDATE**, sin tocar código.
2. **Scoring masivo en `gemini-3.5-flash-lite`** (`google`): es el único que llega a 100 CVs/día en plan gratuito.
3. **Conversacional en `openai/gpt-oss-120b`** (`groq`): twin, asistente y versus son pocas llamadas por sesión, ahí rinde un modelo grande y además saca esas features de la cuota de Gemini, que queda entera para el scoring.
4. **Fallback automático cruzado.** Si el proveedor del template responde `rate_limited` o no está configurado, el router reintenta con el otro. [[Tabla_AI_Requests]] registra **quién respondió de verdad**, no quién estaba configurado.

## Consecuencias
- **Groq no soporta `json_schema` con Llama**: solo modo JSON básico (`json_object`, best-effort). Los prompts de `cv_scoring` y `versus` ya describen el JSON exacto y el gateway tolera la respuesta envuelta en un bloque de código, así que el `response_schema` del template pasa a ser **contrato de validación nuestro**, no una garantía del proveedor.
- **Sin dependencia nueva:** la API de Groq es compatible con OpenAI y se llama con el `httpx.AsyncClient` compartido del lifespan ([[Stack_Tecnologico]]).
- `GROQ_API_KEY` es **opcional**: si falta, el fallback manda todo a Gemini y la app sigue andando ([[Variables_Entorno]]).
- El backoff de 60 s de [[Colas_pgmq]] ahora se dispara solo cuando **los dos** proveedores están saturados.
- **Un 404 también activa el fallback.** "Modelo inexistente" es específico del proveedor: si Gemini retira un modelo, Groq puede responder igual. Al agotarse los dos se propaga el error del proveedor **preferido**, no el del último, para que un "Groq sin configurar" no tape la causa real.
- **Los tokens de razonamiento se separan.** `completion_tokens` de los gpt-oss **incluye** el razonamiento, así que el gateway lo resta de `output_tokens` y lo guarda en `thinking_tokens`: las columnas de [[Tabla_AI_Requests]] significan lo mismo con los dos proveedores.
- **`cost_usd` queda en null para el modelo nuevo:** no hay tarifa verificada de `gemini-3.5-flash-lite`, y se prefiere un costo vacío antes que un precio inventado. Es lo único que se pierde de la trazabilidad de [[ADR_05_IA_Solo_Backend]] hasta confirmar el precio de lista.
- Cambiar de modelo crea una **versión nueva** del prompt, no un UPDATE en su lugar: `candidate_analyses.prompt_template_id` es FK RESTRICT y la caché de [[Flujo_Versus_AI]] se invalida sola al cambiar el `prompt_template_id`.

## Alternativas descartadas
- **Solo Flash-Lite:** desbloquea hoy, pero deja todo colgado de un único proyecto de Google y su cuota por proyecto.
- **Solo Groq:** el techo de 100k tokens/día tapa el requisito de 100 CVs.
- **Key de pago:** es la salida real a producción, pero no es una decisión de código.

## Relacionado
[[ADR_05_IA_Solo_Backend]] · [[Flujo_Scoring]] · [[Flujo_Versus_AI]] · [[Flujo_Digital_Twin]] · [[Flujo_Asistente_Dashboard]] · [[Tabla_Prompt_Templates]] · [[Tabla_AI_Requests]] · [[Planes_y_Limites]] · [[Colas_pgmq]] · [[Bitacora_feature-ai-multi-provider]]
