---
tipo: tabla
dominio: ia
estado: verificado-local
schema: public
migracion: 20260914120500_ai.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, ia, versus]
---

# Tabla_Comparison_Advantages — `public.comparison_advantages`

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| id | bigint identity | PK | — |
| tenant_id / comparison_id | uuid | NN; FK→[[Tabla_Versus_AI]] CASCADE | — |
| side | char(1) | NN, CK en ('A','B') | `advantage_a` / `advantage_b` |
| position | smallint | NN, CK ≥ 0; U `(comparison_id, side, position)` | orden |
| text | text | NN, CK ≤ 500 | cada ventaja |

- Normaliza en 3NF las listas `advantage_a[]` y `advantage_b[]`.
- **Acceso:** SELECT miembros; escritura solo backend.
