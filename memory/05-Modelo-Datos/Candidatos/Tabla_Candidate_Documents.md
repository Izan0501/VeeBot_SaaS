---
tipo: tabla
dominio: candidatos
estado: verificado-local
schema: public
migracion: 20260914120400_candidates.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, candidatos, storage]
---

# Tabla_Candidate_Documents — `public.candidate_documents`

| Columna | Tipo | Restricciones | Origen |
|---|---|---|---|
| id | uuid | PK; U `(tenant_id, id)`; U `(tenant_id, id, candidate_id)` | — |
| tenant_id / candidate_id | uuid | NN; FK `(tenant_id, candidate_id)`→[[Tabla_Candidatos]] CASCADE | — |
| storage_bucket | text | NN, default `cvs` | hoy disco `uploads/` |
| storage_path | text | NN, U; CK: empieza con `{tenant_id}/{candidate_id}/` | — |
| original_filename | text | NN, CK ≤ 255 | `filename` |
| mime_type | text | NN, default `application/pdf`, CK | — |
| size_bytes | bigint | NN, CK > 0 | — |
| sha256 | text | NN, CK hex; U `(tenant_id, sha256)` (no se sube dos veces el mismo archivo) | — |
| processing_status | processing_status | NN, default `uploaded` | `pending_analysis` |
| extraction_method | text | null (`pypdf`) | — |
| extracted_text | text | null; **CV completo** | 🆕 ([[H08_Texto_CV_Perdido]]) |
| text_char_count | integer | CK ≥ 0 | — |
| extraction_version | smallint | NN, default 1 | si cambia, se regeneran los chunks |
| uploaded_by | uuid | FK→`auth.users` SET NULL | — |
| created_at | timestamptz | NN | — |

## Triggers
`enqueue_document_storage_cleanup` (AFTER DELETE): cola `storage_cleanup` ([[Colas_pgmq]]).

## Acceso
- SELECT: miembros. Escritura: **solo backend**.
- `extracted_text` nunca se usa en listados.

Ver [[Storage_Buckets_y_Politicas]] · [[Pipeline_Vectorial]]
