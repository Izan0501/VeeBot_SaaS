---
tipo: estado-actual
dominio: vectores
estado: legacy
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, pinecone, legacy]
---

# Pinecone (estado actual)

| Aspecto | Valor actual | Fuente |
|---|---|---|
| Índice | `PINECONE_INDEX_NAME` (`veebot-index`) | `server/init_db.py:11` |
| Spec | serverless, aws `us-east-1`, 384 dimensiones, coseno | `init_db.py:27-35` |
| Embeddings | `all-MiniLM-L6-v2` local, **CV entero en un solo vector** | `services.py:19,29` |
| Namespace | `user_id` de Mongo | `services.py:52-55` |
| ID de vector | `sanitize_id(nombre del candidato)` | `candidates.py:97` |
| Metadata | `{mongo_id, text: text[:1000]}` (con PII) | `services.py:42-45` |
| Consultas (`query`) | **Nunca** | — |

## Operaciones de borrado
| Ruta | Llamada | Problema |
|---|---|---|
| `DELETE /candidates/{id}` | `delete(ids=[vector_id or sanitize_id(name)], namespace=user_id)` | ✅ Funciona por casualidad: `vector_id` no está en el nivel raíz |
| `DELETE /candidates` | `delete(delete_all=True, namespace=user_id)` | ✅ |
| `DELETE /auth/me` | `delete(ids=[mongo_ids])` sin namespace | ❌ Deja huérfanos |
| `cleanup_expired_candidates` | `delete(ids=[mongo _id])` sin namespace | ❌ Deja huérfanos |
| `delete_user_vectors` | `delete(filter={user_id})`, un campo que no existe | ❌ Deja huérfanos |

Destino: [[Contrato_Pinecone]] · [[Pipeline_Vectorial]] · [[H05_Colision_IDs_Pinecone]] · [[H06_Vectores_Huerfanos]] · [[H07_Truncado_MiniLM]]
