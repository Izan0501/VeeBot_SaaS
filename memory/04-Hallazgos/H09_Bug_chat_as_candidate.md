---
tipo: hallazgo
dominio: ia
severidad: media
estado: abierto
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, bug]
---

# H09 · `chat_as_candidate` usa una variable inexistente

## Evidencia
`for msg in data.history[-6:] if hasattr(data, 'history') else []` (`services.py:222`): `data` no existe en ese scope. El `NameError` se captura y la función siempre devuelve "Disculpa, tuve un problema…".

## Impacto
POST `/chat/{id}` (Digital Twin del backend) nunca funciona; el frontend lo esquiva llamando a Gemini desde el navegador.

## Resolución
El flujo nuevo es [[Flujo_Digital_Twin]], dentro de `refactor/ai-gateway-backend` ([[Ramas_Git]]).
