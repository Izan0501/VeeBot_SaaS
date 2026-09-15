---
tipo: adr
dominio: seguridad
estado: aprobado
confirmado_por_usuario: 2026-09-14
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, rls, visibilidad]
---

# ADR-04 · Pool compartido en el tenant, chats privados

## Decisión (confirmada por el usuario)
- **Compartido entre los miembros activos del tenant:** candidatos, documentos, chunks, análisis, skills, Versus AI, entrevistas, historial de etapas, plantillas y log de emails.
- **Privado de su dueño:** las conversaciones de Digital Twin y del asistente del dashboard ([[Tabla_AI_Conversations]], [[Tabla_AI_Messages]]).
- **Entre tenants:** aislamiento absoluto.

## Consecuencias
- Patrón A (tenant) y patrón C (dueño) en [[RLS_Patrones]].
- Ni owner ni admin leen los chats de otros miembros.
- "Borrar memoria" elimina la conversación, pero **no** devuelve cuota ([[Tabla_Usage_Counters]]).
- El umbral de scoring es único por tenant ([[ADR_09_Settings_por_Tenant]]).

## Relacionado
[[RLS_Matriz]] · [[Mongo_chats]] · [[Mongo_twins_chat]] · [[Flujo_Digital_Twin]]
