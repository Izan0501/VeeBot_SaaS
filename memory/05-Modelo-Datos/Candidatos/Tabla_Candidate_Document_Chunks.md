---
tipo: tabla
dominio: vectores
estado: verificado-local
schema: public
migracion: 20260914120400_candidates.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, pinecone, rag]
---

# Tabla_Candidate_Document_Chunks — `public.candidate_document_chunks`

| Columna | Tipo | Restricciones | Nota |
|---|---|---|---|
| id | uuid | PK | — |
| tenant_id / document_id / candidate_id | uuid | NN; **FK triple** `(tenant_id, document_id, candidate_id)`→[[Tabla_Candidate_Documents]] CASCADE | El chunk siempre pertenece al candidato del documento |
| chunk_index | integer | NN, CK ≥ 0; U `(document_id, chunk_index)` | — |
| char_start / char_end | integer | NN; CK `char_end > char_start ≥ 0` | Offsets sobre `extracted_text`; el texto no se duplica |
| token_count | integer | NN, CK 1–256 | Límite de MiniLM ([[H07_Truncado_MiniLM]]) |
| content_sha256 | text | NN, CK hex | — |
| vector_index_id | uuid | NN, FK→[[Tabla_Vector_Indexes]] RESTRICT | — |
| pinecone_vector_id | text | NN, U; CK igual a `cand#{candidate_id}#doc#{document_id}#chunk#{chunk_index}` | [[Contrato_Pinecone]] |
| sync_status | sync_status | NN, default `pending` | — |
| synced_at | timestamptz | null | — |
| sync_error | text | null | — |
| created_at | timestamptz | NN | — |

**Reconstruir el texto:** `substr(d.extracted_text, c.char_start + 1, c.char_end - c.char_start)`.

**Acceso:** SELECT para miembros; escritura solo por el backend o el worker.

Ver [[Pipeline_Vectorial]] · [[ADR_08_Postgres_Fuente_de_Verdad]]
