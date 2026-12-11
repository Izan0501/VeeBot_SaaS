---
tipo: tabla
dominio: ia
estado: verificado-local
schema: public
migracion: 20260914120500_ai.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, ia, digital-twin, chat]
---

# Tabla_AI_Conversations — `public.ai_conversations`

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| id | uuid | PK; U `(tenant_id, id)` | — |
| tenant_id | uuid | NN, FK→[[Tabla_Tenants]] CASCADE | — |
| user_id | uuid | NN, FK→`auth.users` CASCADE (**dueño; conversación privada**) | `user_id` |
| kind | conversation_kind | NN | `twins_chat` → digital_twin · `chats` → dashboard_assistant |
| candidate_id | uuid | FK `(tenant_id, candidate_id)`→[[Tabla_Candidatos]] CASCADE; CK `(kind = 'digital_twin') = (candidate_id IS NOT NULL)` | reemplaza el sentinel `DASHBOARD_ASSISTANT` |
| title | text | CK ≤ 200 | — |
| last_message_at | timestamptz | lo actualiza un trigger al insertar mensajes | — |
| legacy_mongo_id | text | U (ETL: `mongoUserId:mongoCandidateId`) | — |
| created_at | timestamptz | NN | — |

- U parcial `(tenant_id, user_id, candidate_id)` WHERE `kind = 'digital_twin'`.
- U parcial `(tenant_id, user_id)` WHERE `kind = 'dashboard_assistant'`.

**Acceso** ([[ADR_04_Visibilidad_Pool_Chats_Privados]]):
- SELECT y DELETE: solo el dueño, si sigue siendo miembro activo del tenant.
- INSERT: solo backend.
- "Borrar memoria" = DELETE, que borra los mensajes en cascada; la cuota no cambia.

Ver [[Tabla_AI_Messages]] · [[Flujo_Digital_Twin]] · [[Flujo_Asistente_Dashboard]]
