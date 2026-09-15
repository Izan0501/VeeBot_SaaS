---
tipo: hallazgo
dominio: vectores
severidad: alta
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, pinecone]
---

# H05 · Colisión de IDs de vectores por nombre

## Evidencia
- `vector_id = sanitize_id(candidate_name)` (`candidates.py:97`), y el nombre sale del nombre del archivo.
- `upsert` en el namespace del usuario (`services.py:52-55`).

## Impacto
Dos CVs con el mismo nombre de archivo o candidatos homónimos se **sobrescriben**, y el vector del primero se pierde.

## Resolución en el modelo
ID determinista basado en UUIDs: `cand#{candidate_id}#doc#{document_id}#chunk#{n}` ([[Contrato_Pinecone]], [[Tabla_Candidate_Document_Chunks]]).

## Rama sugerida
`feature/vector-chunking-rag` ([[Ramas_Git]]).
