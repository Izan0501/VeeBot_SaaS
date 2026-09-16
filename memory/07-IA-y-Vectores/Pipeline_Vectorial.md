---
tipo: flujo
dominio: vectores
estado: implementado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
tags: [veebot, pinecone, rag, pipeline]
---

# 🔄 Pipeline vectorial: ingesta, RAG y reconciliación

## Ingesta
1. FastAPI recibe el PDF, lo sube a Storage `cvs/{tenant}/{candidate}/{doc}.pdf` e inserta [[Tabla_Candidatos]] + [[Tabla_Candidate_Documents]] (`uploaded`).
2. Extrae el texto con pypdf, guarda `extracted_text` y pasa a `extracted` (o `extraction_failed`).
3. Divide en chunks de ~200 tokens con 30 de solapamiento y crea [[Tabla_Candidate_Document_Chunks]] en estado `pending`.
4. `pgmq.send('vector_sync', {op: 'upsert', tenant_id, chunk_ids})` ([[Colas_pgmq]]).
5. El worker embebe con MiniLM (384 dimensiones), hace upsert en el namespace del tenant y marca `synced` (o `failed` con `sync_error`).
6. `pgmq.send('ai_scoring', {candidate_id, document_id})` → [[Flujo_Scoring]].

## Recuperación (RAG)
1. Se embebe la pregunta y se consulta Pinecone en `namespace = tenant_id` (filtro opcional `candidate_id`), top-k de 6 a 8.
2. Con los IDs resultantes: `select … from candidate_document_chunks c join candidate_documents d … where c.pinecone_vector_id = any(:ids) and c.tenant_id = :tenant`.
3. Texto con `substr(d.extracted_text, c.char_start + 1, c.char_end - c.char_start)`, que se pasa al prompt de Gemini.
4. En el mensaje del asistente se guarda `retrieved_chunk_ids` ([[Tabla_AI_Messages]]).

## Reconciliación nocturna
El cron `vector_reconcile` encola `{op: 'reconcile', tenant_id}` por tenant activo. El worker compara `list()` de Pinecone con los chunks `synced`: borra los sobrantes y re-encola los que faltan ([[H06_Vectores_Huerfanos]]).

Ver [[Contrato_Pinecone]] · [[ADR_08_Postgres_Fuente_de_Verdad]] · Rama `feature/vector-chunking-rag` ([[Ramas_Git]])
