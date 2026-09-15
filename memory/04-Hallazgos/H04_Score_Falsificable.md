---
tipo: hallazgo
dominio: ia
severidad: alta
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, integridad]
---

# H04 · Score de IA falsificable por el cliente

## Evidencia
- `PATCH /candidates/{id}/analysis` recibe `role`, `score`, `skills` y `summary` del navegador (`candidates.py:187-249`).
- `ImportData.jsx` llama a Gemini y luego a `saveAnalysis`.
- Lo mismo pasa con `/chats/save` y `/twins/{id}/memory/save`: el texto de la IA lo aporta el cliente.

## Impacto
Cualquiera puede inventar scores y respuestas de la IA, y los contadores de uso dejan de ser confiables.

## Resolución en el modelo
- [[ADR_05_IA_Solo_Backend]]: sin GRANT de escritura para `authenticated` ([[RLS_Base_y_Grants]]).

## Rama sugerida
`refactor/ai-gateway-backend` ([[Ramas_Git]]).
