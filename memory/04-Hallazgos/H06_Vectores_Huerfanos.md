---
tipo: hallazgo
dominio: vectores
severidad: media
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, pinecone, gdpr]
---

# H06 · Vectores huérfanos en Pinecone

## Evidencia
- `DELETE /auth/me`: `index.delete(ids=mongo_ids)` sin namespace (`auth.py:225`).
- `cleanup_expired_candidates`: IDs de Mongo sin namespace (`services.py:273`).
- `delete_user_vectors`: filtra por `user_id`, que no existe en la metadata (`services.py:66`).

## Impacto
Quedan vectores con texto de CVs (PII) después de borrar la cuenta o de la retención: incumplimiento de GDPR y costo innecesario.

## Resolución en el modelo
- Trigger al borrar → cola `vector_sync` ([[Colas_pgmq]]).
- Reconciliación nocturna ([[Pipeline_Vectorial]]).
- Purga del namespace al borrar el tenant ([[Cron_y_Retencion]]).
