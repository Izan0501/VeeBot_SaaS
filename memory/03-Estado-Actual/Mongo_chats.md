---
tipo: estado-actual
dominio: ia
estado: legacy
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, mongodb, legacy, chat]
---

# Colección `chats` (asistente del dashboard, MongoDB)

**Escriben:** `/analyze` (`candidates.py:627-646`) y `/chats/save` (`candidates.py:317-332`).
**Lee:** `/chats/history`.
**Borran:** `/chat/dashboard` y la cascada por candidato (inf: nunca coincide, porque `candidate_id` siempre es el sentinel).

| Campo | Tipo | Destino |
|---|---|---|
| `_id` | ObjectId | [[Tabla_AI_Messages]] `.id` (identity nueva) |
| `user_id` | str | [[Tabla_AI_Conversations]] `.user_id` |
| `candidate_id` | `"DASHBOARD_ASSISTANT"` (valor mágico) | `ai_conversations.kind = 'dashboard_assistant'` |
| `role` | user o assistant | `ai_messages.role` |
| `content` | str | `ai_messages.content` |
| `timestamp` | datetime | `ai_messages.created_at` |

Ver [[Flujo_Asistente_Dashboard]] · [[ADR_04_Visibilidad_Pool_Chats_Privados]]
