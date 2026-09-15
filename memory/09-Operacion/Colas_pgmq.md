---
tipo: operacion
dominio: operacion
estado: verificado-local
migracion: 20260914121300_queues_cron.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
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

## Seguridad
- Las colas **no** se exponen por la API (`pgmq_public` desactivado).
- Solo se leen con `DATABASE_URL`.
- Los triggers encolan con funciones `security definer` en `private`.

Ver [[Pipeline_Vectorial]] · [[Flujo_Emails]] · [[Cron_y_Retencion]]
