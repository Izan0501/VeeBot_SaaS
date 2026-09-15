---
tipo: flujo
dominio: ia
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, gemini, asistente, rag]
---

# 💬 Flujo: asistente del dashboard

1. `consume_quota(tenant, 'ai_dashboard_queries')`; si devuelve `false`, 403.
2. Conversación `dashboard_assistant` del usuario, única por `(tenant, user)` ([[Tabla_AI_Conversations]]).
3. **RAG a nivel tenant:** Pinecone sin filtro de candidato → `candidate_id` distintos → [[Vista_Candidate_List]] (nombre, rol, score, top skills). Así no se manda al prompt la lista entera de candidatos, como hace hoy `dashboardChatWithGemini`.
4. Prompt `dashboard_assistant` activo (temp 0.7) con ese contexto y los últimos mensajes.
5. Se insertan [[Tabla_AI_Requests]] y los mensajes en [[Tabla_AI_Messages]].

Reemplaza `/analyze`, `/chats/save` y `/chats/history` ([[Mongo_chats]]). Limpiar el chat = DELETE de la conversación (solo el dueño).
