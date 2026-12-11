---
tipo: hallazgo
dominio: ia
severidad: alta
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, digital-twin, versus]
---

# H08 · El texto completo del CV nunca se guarda

## Evidencia
- `insert_candidate` guarda `text_preview[:200]` (`database.py:34`).
- `GET /candidates/{id}` devuelve `text` o, si no hay, `summary` (`candidates.py:183`); `text` nunca existe.
- Versus en el backend usa `text_preview[:2000]`, que en realidad son 200 caracteres (`features.py:178-179`).

## Impacto
- El Digital Twin "es" el candidato conociendo solo el summary.
- Versus compara casi sin datos.
- No se puede volver a hacer scoring sin el PDF.

## Resolución en el modelo
- `extracted_text` en [[Tabla_Candidate_Documents]].
- RAG con chunks ([[Flujo_Digital_Twin]], [[Flujo_Versus_AI]]).
- En la ETL se vuelven a extraer los PDFs ([[ETL_Runbook]]).
