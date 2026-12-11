---
tipo: tabla
dominio: ia
estado: verificado-local
schema: public
migracion: 20260914120500_ai.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, ia, chat]
---

# Tabla_AI_Messages — `public.ai_messages`

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| id | bigint identity | PK; **se ordena por `id`** (usuario y asistente comparten `created_at` en la misma transacción) | `_id` |
| tenant_id / conversation_id | uuid | NN; FK→[[Tabla_AI_Conversations]] CASCADE | — |
| role | message_role | NN | `role` |
| content | text | NN, CK ≤ 32000 | `content` |
| ai_request_id | uuid | FK→[[Tabla_AI_Requests]] SET NULL (ai_request_id); CK `role = 'assistant' OR ai_request_id IS NULL` | — |
| retrieved_chunk_ids | uuid[] | null (trazabilidad del RAG) | — |
| created_at | timestamptz | NN | `timestamp` |

- **Trigger `touch_conversation`:** actualiza `ai_conversations.last_message_at`.
- **Acceso:** SELECT solo el dueño de la conversación (subconsulta sobre `ai_conversations` con RLS); INSERT solo backend.
