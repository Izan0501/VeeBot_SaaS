---
tipo: flujo
dominio: ia
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, gemini, digital-twin, rag]
---

# 🧬 Flujo: Digital Twin AI

1. Se verifica con el cliente del usuario que el candidato es visible para él ([[Integridad_Service_Role]]).
2. `consume_quota(tenant, 'twin_messages')`; si devuelve `false`, 403 ([[Cuota_Atomica]]).
3. Se busca o crea la conversación `(tenant, user, candidate, kind = digital_twin)` ([[Tabla_AI_Conversations]]).
4. **RAG** filtrado por `candidate_id`: top 6–8 chunks, más los últimos 6 mensajes ordenados por `id` ([[Pipeline_Vectorial]]).
5. Prompt `digital_twin` activo: primera persona y solo lo que dice el CV recuperado (temp 0.7, 1024 tokens).
6. Se inserta [[Tabla_AI_Requests]].
7. Se insertan en [[Tabla_AI_Messages]] el mensaje `user` y el `assistant` (este con `ai_request_id` y `retrieved_chunk_ids`). El trigger actualiza `last_message_at`.

## Borrar memoria
DELETE de la conversación (RLS: solo el dueño). Los mensajes se borran en cascada y `usage_counters` **no** cambia (se evita el hueco de "amnesia").

Reemplaza `/chat/{id}` ([[H09_Bug_chat_as_candidate]]), `/twins/{id}/memory/save` y `/simulate/chat`. Resuelve [[H08_Texto_CV_Perdido]].
