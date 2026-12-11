---
tipo: adr
dominio: modelo-datos
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, integridad, multitenant]
---

# ADR-06 · Integridad multi-tenant con FKs compuestas

## Decisión
- Toda tabla padre declara `UNIQUE (tenant_id, id)`.
- Los hijos referencian `FOREIGN KEY (tenant_id, x_id) REFERENCES padre (tenant_id, id)`.
- Las FKs opcionales usan `ON DELETE SET NULL (x_id)` (PG15+), así se anula solo esa columna y `tenant_id` se conserva.

## Consecuencias
- Es **imposible** que una fila apunte a otra de un tenant distinto, incluso con service role o con un bug del backend.
- Los índices compuestos empiezan por `tenant_id` ([[Indices]]).

## Relacionado
[[Relaciones_y_Cascadas]] · [[Integridad_Service_Role]] · [[H01_Aislamiento_por_user_id]]
