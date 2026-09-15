---
tipo: flujo
dominio: vectores
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, pinecone, contrato]
---

# 📌 Contrato Supabase ↔ Pinecone

| Elemento | Regla | Antes ([[Pinecone_Actual]]) |
|---|---|---|
| Índice | Registrado en [[Tabla_Vector_Indexes]]; cada chunk guarda su `vector_index_id` | `PINECONE_INDEX_NAME` |
| Namespace | `tenant_id::text` (UUID en minúsculas) | `user_id` de Mongo |
| Vector ID | `cand#{candidate_id}#doc#{document_id}#chunk#{chunk_index}` (CHECK en [[Tabla_Candidate_Document_Chunks]]) | `sanitize_id(nombre)` |
| Metadata | `{tenant_id, candidate_id, document_id, chunk_index, embedding_model, content_sha256}`, **sin PII ni texto** | `{mongo_id, text[:1000]}` |
| Borrar un candidato | `list(prefix="cand#{id}#")` y luego `delete(ids)` en su namespace (el listado por prefijo solo existe en serverless) | IDs incorrectos |
| Purgar un tenant | `delete(delete_all=True, namespace=tenant_id)` | — |
| Cambio de modelo | Índice nuevo `building` → backfill por cola → `active`, y el anterior `deprecated` | — |

> [!important] Doble verificación de tenant
> Todo resultado de Pinecone se vuelve a buscar en Postgres filtrando por `tenant_id` antes de usarlo en un prompt ([[Pipeline_Vectorial]]).

Ver [[ADR_08_Postgres_Fuente_de_Verdad]] · [[Colas_pgmq]]
