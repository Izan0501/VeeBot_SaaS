---
tipo: flujo
dominio: ia
estado: implementado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
tags: [veebot, gemini, digital-twin, rag]
---

# 🧬 Flujo: Digital Twin AI

1. Se verifica con el cliente del usuario que el candidato es visible para él ([[Integridad_Service_Role]]).
2. `consume_quota(tenant, 'twin_messages')`; si devuelve `false`, 403 ([[Cuota_Atomica]]).
3. Se busca o crea la conversación `(tenant, user, candidate, kind = digital_twin)` ([[Tabla_AI_Conversations]]).
4. **RAG** filtrado por `candidate_id`: top 6–8 chunks, más los últimos 6 mensajes ordenados por `id` ([[Pipeline_Vectorial]]).
5. Prompt `digital_twin` activo: primera persona y solo lo que dice el CV recuperado (temp 0.7, 1024 tokens). Proveedor según el template: hoy Groq con `llama-3.3-70b-versatile`, con Gemini de fallback ([[ADR_15_Proveedor_IA_Multi]]).
6. Se inserta [[Tabla_AI_Requests]].
7. Se insertan en [[Tabla_AI_Messages]] el mensaje `user` y el `assistant` (este con `ai_request_id` y `retrieved_chunk_ids`). El trigger actualiza `last_message_at`.

## Borrar memoria
DELETE de la conversación (RLS: solo el dueño). Los mensajes se borran en cascada y `usage_counters` **no** cambia (se evita el hueco de "amnesia").

## Detalles de implementación (checkpoint 4)
- Si Pinecone no está configurado o no devuelve nada, el contexto sale de `extracted_text` truncado: el twin sigue funcionando con el CV completo.
- Los chunks recuperados se vuelven a leer de Postgres filtrando por `tenant_id` y `candidate_id`, y sus `id` quedan en `ai_messages.retrieved_chunk_ids`.
- El registro de `ai_requests` se hace en la misma transacción que los dos mensajes; si Gemini falla, se registra aparte con `log_failure` ([[Tabla_AI_Requests]]).

Reemplaza `/chat/{id}` ([[H09_Bug_chat_as_candidate]]), `/twins/{id}/memory/save` y `/simulate/chat`. Resuelve [[H08_Texto_CV_Perdido]].
