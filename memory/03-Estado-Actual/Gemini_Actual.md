---
tipo: estado-actual
dominio: ia
estado: legacy
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, gemini, legacy]
---

# Gemini 2.5 Flash (estado actual)

## Backend (`google-genai`)
| Función | Archivo | Configuración | Uso real |
|---|---|---|---|
| `raw_gemini_request` | `services.py:73-104` | temp 0.1, modo JSON opcional, 3 reintentos | Base |
| `get_ai_score` | `services.py:106-170` | JSON, rúbrica de 0 a 100 | Sin uso en el flujo de upload (inf) |
| `analyze_candidate_with_groq` | `services.py:172-195` | Texto | POST `/analyze` |
| `chat_as_candidate` | `services.py:197-240` | temp 0.7, 1024 tokens | ❌ Roto ([[H09_Bug_chat_as_candidate]]) |
| `compare_candidates` | `features.py:163-214` | temp 0.5, JSON | POST `/analyze/compare` |
| `chat_with_candidate` | `features.py:217-269` | temp 0.7, 1024 tokens | POST `/simulate/chat` |

## Frontend (`client/src/api/geminiClient.js`, commit `bd9b667`)
- REST `v1beta/models/gemini-2.5-flash:generateContent?key=${VITE_GEMINI_API_KEY}`.
- `analyzeCVWithGemini`, `compareWithGemini`, `dashboardChatWithGemini` y `digitalTwinChatWithGemini`.
- Reintentos ante 429/503. Temperatura siempre 0.1: se ignora `generationConfig` ([[H16_Gemini_Config_Ignorada]]).
- No se capturan `usage_metadata` ni `finish_reason`, así que no hay logs.

## Destino
- Prompts versionados en [[Tabla_Prompt_Templates]].
- Llamadas en [[Tabla_AI_Requests]].
- Todo pasa por el backend ([[ADR_05_IA_Solo_Backend]]).
