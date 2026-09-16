---
tipo: hallazgo
dominio: ia
severidad: baja
estado: cerrado
rama: refactor/ai-gateway-backend
actualizado: 2026-09-16
tags: [veebot, hallazgo, gemini]
---

# H16 · `geminiClient.js` ignora `generationConfig`

## Evidencia
- `geminiRequest({ systemPrompt, userPrompt, history, jsonMode })` solo lee esos cuatro parámetros y fija `temperature: 0.1`.
- `dashboardChatWithGemini` (temp 0.7) y `digitalTwinChatWithGemini` (temp 0.7, 1024 tokens) pasan un `generationConfig` que nunca se aplica.

## Impacto
El twin y el asistente responden con temperatura 0.1 y sin tope de tokens, a diferencia del backend (0.7 y 1024).

## Resolución ✅ (Parte C, 2026-09-16)
- La configuración por feature vive en [[Tabla_Prompt_Templates]] y la aplica `integrations/gemini.py`: modelo, `temperature`, `max_output_tokens` y `response_schema` salen de la plantilla activa, no del código.
- `client/src/api/geminiClient.js` **se eliminó**: ya no hay forma de llamar a Gemini con otra configuración ([[ADR_05_IA_Solo_Backend]] · [[Bitacora_refactor-ai-gateway-backend]]).
- Verificado en el E2E del checkpoint 5: el twin respondió con la temperatura y el tope de tokens de su plantilla (0.7 / 1024).
