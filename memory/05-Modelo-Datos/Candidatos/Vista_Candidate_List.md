---
tipo: vista
dominio: candidatos
estado: verificado-local
schema: public
migracion: 20260914120800_indexes_views.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, vista, candidatos, api]
---

# Vista_Candidate_List — `public.v_candidate_list`

`WITH (security_invoker = true)`: aplica la RLS de las tablas base.

| Columna | Fuente |
|---|---|
| id, tenant_id, full_name, email, phone, source, pipeline_stage, stage_changed_at, uploaded_by, expires_at, created_at, updated_at | [[Tabla_Candidatos]] |
| analysis_id, inferred_role, role_family, score, summary, fit_tier, auto_rejected, analyzed_at | [[Tabla_Candidate_Analyses]] (`is_current`) |
| skills (`text[]`, en orden de `position`) | [[Tabla_Candidate_Skills]] + [[Tabla_Skills]] |
| processing_status | último documento ([[Tabla_Candidate_Documents]]) |

- Reemplaza a `get_all_candidates_from_db` ([[Backend_Endpoints]]).
- Las fechas salen como `timestamptz` en ISO ([[H14_Fechas_Sin_Anio]]).
- **No** expone `extracted_text`.
- Uso típico: `.from('v_candidate_list').select('*').eq('tenant_id', activeTenantId).order('score', { ascending: false })`.

## 🔁 R26 · Rendimiento (verificado en local el 2026-09-15)
- **Primera versión:** skills y documento se obtenían con `LEFT JOIN LATERAL` por fila. Con 10k candidatos y RLS activa tardaba **~65 ms**, por encima del objetivo de 50 ms ([[Checklist_Verificacion]]): 10k subconsultas de agregación y 23k recorridos de `skills`.
- **Implementación actual:** joins agrupados.
  - Skills: `group by (tenant_id, candidate_id)`.
  - Último documento: `distinct on (tenant_id, candidate_id)`.
- El filtro `tenant_id = :x` se propaga a las subconsultas por equivalencia del join y se agrega una sola vez por tenant, en vez de una vez por fila.
- **Regla:** filtrar siempre por `tenant_id` al consultar la vista. Sin filtro, RLS igual limita las filas, pero el agregado recorre todo lo visible.
