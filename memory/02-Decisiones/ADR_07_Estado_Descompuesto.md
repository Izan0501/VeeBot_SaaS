---
tipo: adr
dominio: candidatos
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, pipeline, estados]
---

# ADR-07 · Estado del candidato en tres dimensiones

## Contexto
`candidates.status` mezcla tres cosas distintas ([[Mongo_candidates]]):
- procesamiento: `pending_analysis`;
- clasificación de la IA: `Alto`, `Medio`, `Bajo Potencial`, `Rechazado Automático`;
- acciones del reclutador: `Entrevista`, `Rechazado`.

## Decisión
| Dimensión | Dónde vive | Enum |
|---|---|---|
| Procesamiento | [[Tabla_Candidate_Documents]] | `processing_status` |
| Clasificación IA | [[Tabla_Candidate_Analyses]] (con `threshold_snapshot`) | `fit_tier` |
| Pipeline del reclutador | [[Tabla_Candidatos]] + historial en [[Tabla_Candidate_Stage_Events]] | `pipeline_stage` |

## 🔁 Refinamiento de implementación
- **R1.** El historial de etapas lo escribe **solo un trigger** (`security definer`) al insertar o cambiar `pipeline_stage`. El backend puede pasar el motivo con `set_config('app.stage_reason', …, true)`; los clientes no pueden falsificar eventos.

## Relacionado
[[Enums]] · [[Mapeo_Mongo_SQL]] · [[Flujo_Emails]]
