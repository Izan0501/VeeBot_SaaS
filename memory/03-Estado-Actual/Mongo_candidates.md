---
tipo: estado-actual
dominio: candidatos
estado: legacy
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, mongodb, legacy]
---

# Colección `candidates` (MongoDB)

**Escriben:**
- `database.py:20-40` (`insert_candidate`)
- `candidates.py:238-241` (PATCH analysis)
- `features.py:141-155` (seed)
- `communications.py:241-245` (cambio de estado al enviar email)

| Campo | Tipo | Destino |
|---|---|---|
| `_id` | ObjectId | [[Tabla_Candidatos]] `.id` |
| `user_id` | str (**no hay tenant_id**) | `tenant_id` + `uploaded_by` |
| `filename` | str | [[Tabla_Candidate_Documents]] `.original_filename` |
| `name` | str (sale del nombre del archivo) | `candidates.full_name` |
| `role` | str | [[Tabla_Candidate_Analyses]] `.inferred_role` |
| `score` | int | `candidate_analyses.score` |
| `status` | texto que mezcla tres dimensiones | ver [[ADR_07_Estado_Descompuesto]] |
| `summary` | str | `candidate_analyses.summary` |
| `skills` | str[] | [[Tabla_Skills]] + [[Tabla_Candidate_Skills]] |
| `email` | str? | `candidates.email` |
| `text_preview` | str (**solo 200 caracteres**, `database.py:34`) | ❌ se re-extrae del PDF ([[H08_Texto_CV_Perdido]]) |
| `upload_date` | datetime local | `candidates.created_at` |
| `analysis_date` | datetime UTC | `candidate_analyses.created_at` |
| `ai_analysis_raw` | dict (incluye `vector_id`) | `candidate_analyses.raw_response` |
| `text` (inf) | nunca se escribe; se lee en `candidates.py:183` | `candidate_documents.extracted_text` |
| `ai_analysis` (inf) | clave legacy leída en `database.py:52-53` | ❌ |

Hallazgos: [[H01_Aislamiento_por_user_id]] · [[H05_Colision_IDs_Pinecone]] · [[H14_Fechas_Sin_Anio]]
