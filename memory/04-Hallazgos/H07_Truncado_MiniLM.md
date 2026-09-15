---
tipo: hallazgo
dominio: vectores
severidad: media
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, embeddings]
---

# H07 · Embedding truncado a 256 tokens

## Evidencia
`embedding_model.encode(text)` recibe el CV completo (`services.py:29`). `all-MiniLM-L6-v2` trunca la entrada a 256 word pieces.

## Impacto
Cada vector representa solo el inicio del CV (datos de contacto y resumen), así que la búsqueda semántica sobre la experiencia no funciona.

## Resolución en el modelo
- Chunks de ~200 tokens con solapamiento ([[Tabla_Candidate_Document_Chunks]], [[Pipeline_Vectorial]]).
- Registro del modelo usado en [[Tabla_Vector_Indexes]].
