---
tipo: hallazgo
dominio: ia
severidad: media
estado: cerrado
rama: refactor/ai-gateway-backend
actualizado: 2026-09-16
tags: [veebot, hallazgo, bug]
---

# H09 · `chat_as_candidate` usa una variable inexistente

## Evidencia
`for msg in data.history[-6:] if hasattr(data, 'history') else []` (`services.py:222`): `data` no existe en ese scope. El `NameError` se captura y la función siempre devuelve "Disculpa, tuve un problema…".

## Impacto
POST `/chat/{id}` (Digital Twin del backend) nunca funciona; el frontend lo esquiva llamando a Gemini desde el navegador.

## Resolución ✅ (2026-09-16)
- El `services.py` que contenía el bug **se borró** en el checkpoint 5; `POST /chat/{id}` lo reimplementa `server/api/ai.py` según [[Flujo_Digital_Twin]] (checkpoint 4).
- Verificado con tests (`test_api_ai.py`: contexto del CV, historial del turno anterior, cuota y 404 cruzado) y con el E2E de Gemini real, donde el twin respondió en primera persona.
- Con la Parte C el frontend dejó de esquivarlo: `DigitalTwin.jsx` llama a `candidatesAPI.chatWithCandidate` ([[Bitacora_refactor-ai-gateway-backend]]).
