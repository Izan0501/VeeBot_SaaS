---
tipo: tabla
dominio: ia
estado: verificado-local
schema: public
migracion: 20260914120500_ai.sql
rama: fix/db-review-hardening
actualizado: 2026-09-16
tags: [veebot, tabla, ia, logs, costos]
---

# Tabla_AI_Requests — `public.ai_requests` (logs de IA)

| Columna | Tipo | Restricciones | Nota |
|---|---|---|---|
| id | uuid | PK; U `(tenant_id, id)` | UUID porque la referencian los artefactos |
| tenant_id | uuid | NN, FK→[[Tabla_Tenants]] CASCADE | — |
| user_id | uuid | FK→`auth.users` SET NULL | null = job del sistema |
| feature | ai_feature | NN | — |
| prompt_template_id | uuid | FK→[[Tabla_Prompt_Templates]] SET NULL | — |
| provider / model | text | NN (`google` o `groq` / el modelo usado) | Lo escribe el backend con **quién respondió de verdad**: si el fallback cambió de proveedor, queda el que sirvió, no el del template ([[ADR_15_Proveedor_IA_Multi]]) |
| candidate_id | uuid | FK `(tenant_id, candidate_id)`→candidates SET NULL (candidate_id) | — |
| conversation_id | uuid | FK `(tenant_id, conversation_id)`→[[Tabla_AI_Conversations]] SET NULL (conversation_id) | — |
| status | ai_request_status | NN | — |
| attempt_count | smallint | NN, default 1, CK ≥ 1 | reintentos 429/503 |
| http_status / error_code / error_message | integer / text / text | null | — |
| finish_reason | text | null | STOP, MAX_TOKENS, SAFETY… |
| prompt_tokens / output_tokens / thinking_tokens / cached_tokens / total_tokens | integer | CK ≥ 0 | `usage_metadata` de Gemini. Con Groq, `thinking_tokens` son los `reasoning_tokens` de los gpt-oss y se **restan** de `output_tokens`, porque su `completion_tokens` los incluye ([[ADR_15_Proveedor_IA_Multi]]) |
| latency_ms | integer | CK ≥ 0 | — |
| cost_usd | numeric(12,6) | CK ≥ 0 | con la tarifa vigente |
| request_sha256 | text | CK hex | caché y deduplicación, sin guardar el prompt |
| created_at | timestamptz | NN | — |

- Prompts y respuestas crudos **no** se guardan (PII).
- Retención de 180 días ([[Cron_y_Retencion]]); particionar por mes a partir de ~10M filas.
- **Acceso:** SELECT solo owner/admin; escritura solo backend ([[ADR_05_IA_Solo_Backend]]).
