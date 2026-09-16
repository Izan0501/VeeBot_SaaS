---
tipo: tabla
dominio: ia
estado: verificado-local
schema: platform
migracion: 20260914120500_ai.sql
rama: fix/db-review-hardening
actualizado: 2026-09-16
tags: [veebot, tabla, platform, gemini, prompts]
---

# Tabla_Prompt_Templates — `platform.prompt_templates`

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK |
| feature | ai_feature | NN |
| version | integer | NN, CK > 0; U `(feature, version)` |
| provider | text | NN, default `google`, CK `in ('google','groq')`; agregada en la migración 17 ([[ADR_15_Proveedor_IA_Multi]]) |
| model | text | NN, default `gemini-2.5-flash` |
| system_prompt | text | NN |
| user_prompt_template | text | NN; variables `{cv_text}`, `{ai_niche}`, `{candidate_a}`… |
| temperature | numeric(3,2) | NN, CK 0–2 |
| max_output_tokens | integer | CK > 0 |
| response_schema | jsonb | JSON Schema para el `response_schema` de Gemini |
| is_active | boolean | NN, default false; U parcial `(feature)` WHERE `is_active` |
| created_at | timestamptz | NN |

## Seed (migración `20260914121400_reference_data.sql`)
| feature | versión | proveedor | modelo | temp | activo | Nota |
|---|---|---|---|---|---|---|
| cv_scoring | 1 | groq | llama-3.3-70b-versatile | 0.10 | no | Legacy: la ETL lo asigna a análisis migrados (🔁 R24) |
| cv_scoring | 2 | google | gemini-2.5-flash | 0.10 | no | Desactivado en la migración 17: 20 req/día de cuota gratuita |
| versus | 1 | google | gemini-2.5-flash | 0.50 | no | Ídem |
| digital_twin | 1 | google | gemini-2.5-flash | 0.70 (1024 tokens) | no | Ídem |
| dashboard_assistant | 1 | google | gemini-2.5-flash | 0.70 | no | Ídem |

## Activos (migración 17, `20260916200000_ai_multi_provider.sql`)
Mismos prompts, esquemas y temperaturas: solo cambian proveedor y modelo ([[ADR_15_Proveedor_IA_Multi]]).

| feature | versión | proveedor | modelo | Por qué |
|---|---|---|---|---|
| cv_scoring | 3 | google | gemini-3.5-flash-lite | Volumen: ~1.000 req/día y sin tope diario de tokens, los 100 CVs entran |
| versus | 3 | groq | openai/gpt-oss-120b | Pocas llamadas y mejor razonamiento comparativo |
| digital_twin | 3 | groq | openai/gpt-oss-120b | Ídem, conversacional |
| dashboard_assistant | 3 | groq | openai/gpt-oss-120b | Ídem, conversacional |

Las v2 de esas tres features quedaron **inactivas**: apuntaban a `llama-3.3-70b-versatile`, que Groq retiró. Lo corrige la migración 18 (`20260916210000_groq_model_gpt_oss.sql`).

> [!note] El `provider` es una preferencia, no una garantía
> Si el proveedor del template está saturado o sin clave, el router usa el otro y lo deja registrado en [[Tabla_AI_Requests]].

**Acceso:** esquema `platform`, solo backend. Ver [[Gemini_Actual]] · [[H16_Gemini_Config_Ignorada]] · [[Flujo_Scoring]]
