---
tipo: estado-actual
dominio: billing
estado: legacy
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, mongodb, legacy, cuotas]
---

# Colección `user_usage` (contadores del paywall, MongoDB)

**Escriben:** `$inc` con `upsert` en `candidates.py:310-314`, `407-411`, `529-533` y `601-605`.

| Campo | Tipo | Destino |
|---|---|---|
| `user_id` | str | [[Tabla_Usage_Counters]] `.tenant_id` (tenant personal) |
| `ai_queries_count` | int | métrica `ai_dashboard_queries`, `period_start = 1970-01-01` |
| `digital_twin_count` | int | métrica `twin_messages` |

- Nunca se reinicia: el límite es de por vida.
- Primero se lee y después se incrementa, sin atomicidad ([[H10_Paywall_No_Atomico]]).

Ver [[Cuota_Atomica]] · [[Planes_y_Limites]]
