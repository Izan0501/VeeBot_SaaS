---
tipo: hallazgo
dominio: ia
severidad: baja
estado: abierto
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, gemini]
---

# H16 · `geminiClient.js` ignora `generationConfig`

## Evidencia
- `geminiRequest({ systemPrompt, userPrompt, history, jsonMode })` solo lee esos cuatro parámetros y fija `temperature: 0.1`.
- `dashboardChatWithGemini` (temp 0.7) y `digitalTwinChatWithGemini` (temp 0.7, 1024 tokens) pasan un `generationConfig` que nunca se aplica.

## Impacto
El twin y el asistente responden con temperatura 0.1 y sin tope de tokens, a diferencia del backend (0.7 y 1024).

## Resolución
- La configuración por feature pasa a [[Tabla_Prompt_Templates]] (`temperature`, `max_output_tokens`).
- Se elimina el cliente del navegador ([[ADR_05_IA_Solo_Backend]]).
