---
tipo: estado-actual
dominio: ia
estado: legacy
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, mongodb, legacy, digital-twin]
---

# Colección `twins_chat` (memoria del Digital Twin, MongoDB)

**Escriben:** `/chat/{id}` (`candidates.py:500-523`) y `/twins/{id}/memory/save` (`candidates.py:387-402`).
**Lee:** `/twins/{id}/memory`.
**Borran:** `DELETE /twins/{id}/memory`, `DELETE /candidates/{id}` y `DELETE /candidates`.

| Campo | Tipo | Destino |
|---|---|---|
| `_id` | ObjectId | [[Tabla_AI_Messages]] `.id` |
| `user_id` | str | [[Tabla_AI_Conversations]] `.user_id` |
| `candidate_id` | str | `ai_conversations.candidate_id` (`kind = 'digital_twin'`) |
| `role` | user o assistant | `ai_messages.role` |
| `content` | str | `ai_messages.content` |
| `timestamp` | datetime | `ai_messages.created_at` |

Ver [[Flujo_Digital_Twin]] · [[H09_Bug_chat_as_candidate]]
