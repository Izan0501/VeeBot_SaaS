---
tipo: hallazgo
dominio: seguridad
severidad: critica
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, multitenant]
---

# H01 · Aislamiento por `user_id`, no por tenant

## Evidencia
- Todas las consultas filtran por `user_id` (`database.py:48`, `candidates.py:168-171`).
- Los usuarios Free no tienen `tenant_id` (`auth.py:20-30`).

## Impacto
- No hay frontera de agencia: un tenant no puede compartir candidatos entre sus reclutadores.
- La seguridad depende de que cada endpoint recuerde filtrar, y varios no lo hacen ([[H02_IDOR_Endpoints]]).

## Resolución en el modelo
[[ADR_02_Tenant_Obligatorio]] · [[ADR_06_FKs_Compuestas]] · [[RLS_Matriz]]
