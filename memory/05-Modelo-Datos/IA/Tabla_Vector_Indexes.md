---
tipo: tabla
dominio: vectores
estado: verificado-local
schema: platform
migracion: 20260914120400_candidates.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, platform, pinecone]
---

# Tabla_Vector_Indexes — `platform.vector_indexes`

| Columna | Tipo | Restricciones | Valor seed |
|---|---|---|---|
| id | uuid | PK | `00000000-0000-4000-8000-000000000001` |
| provider | text | NN, default `pinecone`, CK | pinecone |
| index_name | text | NN, U | veebot-index |
| dimension | integer | NN, CK > 0 | 384 |
| metric | text | NN, CK en (cosine, dotproduct, euclidean) | cosine |
| embedding_model | text | NN | sentence-transformers/all-MiniLM-L6-v2 |
| cloud_region | text | NN | aws/us-east-1 |
| status | text | NN, default `active`, CK en (active, building, deprecated) | active |
| created_at | timestamptz | NN | — |

- U parcial `(provider)` WHERE `status = 'active'`: un solo índice activo por proveedor.
- 🔁 Se crea en la migración de candidatos porque los chunks la referencian.
- **Re-indexado:** índice nuevo en `building` → backfill → pasa a `active` y el anterior a `deprecated` ([[Pipeline_Vectorial]]).

Ver [[Contrato_Pinecone]] · [[Pinecone_Actual]]
