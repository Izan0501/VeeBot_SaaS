---
tipo: adr
dominio: vectores
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, pinecone, rag]
---

# ADR-08 · Postgres es la fuente de verdad; Pinecone, un índice derivado

## Decisión
- Postgres guarda el texto completo del CV ([[Tabla_Candidate_Documents]]) y los chunks como offsets ([[Tabla_Candidate_Document_Chunks]]).
- Pinecone guarda solo vectores, con metadata **sin PII** ([[Contrato_Pinecone]]).
- Todo vector se puede reconstruir desde Postgres.

## Consecuencias
- Reconciliación nocturna para detectar huérfanos ([[Pipeline_Vectorial]]).
- Re-indexado por cola cuando cambia el modelo de embeddings ([[Tabla_Vector_Indexes]]).
- El borrado por GDPR es simple: cascadas en Postgres y la cola se encarga de Pinecone.

## Resuelve
[[H05_Colision_IDs_Pinecone]] · [[H06_Vectores_Huerfanos]] · [[H07_Truncado_MiniLM]] · [[H08_Texto_CV_Perdido]]
