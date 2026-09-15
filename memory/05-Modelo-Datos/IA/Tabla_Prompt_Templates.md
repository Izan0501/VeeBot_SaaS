---
tipo: tabla
dominio: ia
estado: verificado-local
schema: platform
migracion: 20260914120500_ai.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, platform, gemini, prompts]
---

# Tabla_Prompt_Templates — `platform.prompt_templates`

| Columna | Tipo | Restricciones |
|---|---|---|
| id | uuid | PK |
| feature | ai_feature | NN |
| version | integer | NN, CK > 0; U `(feature, version)` |
| model | text | NN, default `gemini-2.5-flash` |
| system_prompt | text | NN |
| user_prompt_template | text | NN; variables `{cv_text}`, `{ai_niche}`, `{candidate_a}`… |
| temperature | numeric(3,2) | NN, CK 0–2 |
| max_output_tokens | integer | CK > 0 |
| response_schema | jsonb | JSON Schema para el `response_schema` de Gemini |
| is_active | boolean | NN, default false; U parcial `(feature)` WHERE `is_active` |
| created_at | timestamptz | NN |

## Seed (migración `20260914121400_reference_data.sql`)
| feature | versión | modelo | temp | activo | Nota |
|---|---|---|---|---|---|
| cv_scoring | 1 | llama-3.3-70b-versatile | 0.10 | no | Legacy: la ETL lo asigna a análisis migrados (🔁 R24) |
| cv_scoring | 2 | gemini-2.5-flash | 0.10 | sí | Prompt de `analyzeCVWithGemini` |
| versus | 1 | gemini-2.5-flash | 0.50 | sí | Prompt de `compareWithGemini` |
| digital_twin | 1 | gemini-2.5-flash | 0.70 (1024 tokens) | sí | Prompt del twin |
| dashboard_assistant | 1 | gemini-2.5-flash | 0.70 | sí | Prompt del asistente |

**Acceso:** esquema `platform`, solo backend. Ver [[Gemini_Actual]] · [[H16_Gemini_Config_Ignorada]] · [[Flujo_Scoring]]
