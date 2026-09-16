---
tipo: operacion
dominio: operacion
estado: verificado-local
migracion: 20260914121300_queues_cron.sql
rama: fix/db-review-hardening
actualizado: 2026-09-16
tags: [veebot, pgmq, colas, workers]
---

# 📬 Colas (Supabase Queues / pgmq)

| Cola | Productor | Consumidor | Mensaje |
|---|---|---|---|
| `vector_sync` | Ingesta, trigger de borrado de candidato o tenant, cron de reconciliación | Worker FastAPI | `{op: upsert\|delete_prefix\|delete_namespace\|reconcile, tenant_id, chunk_ids?, prefix?}` |
| `ai_scoring` | Ingesta | Worker FastAPI | `{tenant_id, candidate_id, document_id}` |
| `email_outbox` | Backend | Worker FastAPI | `{email_message_id}` |
| `storage_cleanup` | Trigger AFTER DELETE en [[Tabla_Candidate_Documents]] | Worker FastAPI | `{bucket, path}` |

## Cómo consume el worker
1. `select * from pgmq.read('<cola>', 60, 10)`: 60 s de visibilidad y 10 mensajes por lote.
2. Procesa cada mensaje de forma idempotente.
3. Si sale bien, `pgmq.archive('<cola>', msg_id)`. Si falla, se deja vencer la visibilidad (reintento) y a partir de `read_ct > 5` se archiva y se registra el error.

## Implementación (`server/workers/`, checkpoint 4)
- `python -m workers` levanta todas las colas implementadas; `python -m workers vector_sync` solo una.
- `runner.py` es el bucle genérico: lee el lote, ejecuta el handler, archiva, y si no hay mensajes espera antes de volver a leer. Un handler que falla no corta el bucle.
- Handlers:
  - `vector_sync`: `upsert` (embebe los chunks `pending` y los marca `synced`), `delete_prefix`, `delete_namespace` y `reconcile`.
  - `ai_scoring`: [[Flujo_Scoring]] completo, en una transacción.
  - `email_outbox`: reclama el mensaje (`queued`/`failed` → `sending`) en una sola sentencia, envía por SMTP y marca `sent` o `failed`; se rinde tras 3 intentos ([[Flujo_Emails]]).
  - `storage_cleanup`: borra el objeto del bucket; si ya no está, no hace nada (idempotente).
- **Idempotencia:** `upsert` vuelve a leer los chunks y solo procesa los que siguen `pending` o `failed`; un mensaje repetido no duplica vectores porque el ID es determinista ([[Contrato_Pinecone]]). `ai_scoring` no crea un análisis nuevo si ya hay uno vigente para ese documento.
- **Sin Pinecone configurado** el handler marca los chunks `failed` con `sync_error` y archiva el mensaje: no reintenta indefinidamente en desarrollo.

## Seguridad
- Las colas **no** se exponen por la API (`pgmq_public` desactivado).
- Solo se leen con `DATABASE_URL`.
- Los triggers encolan con funciones `security definer` en `private`.

Ver [[Pipeline_Vectorial]] · [[Flujo_Emails]] · [[Cron_y_Retencion]]
