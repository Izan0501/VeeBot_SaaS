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
- **Idempotencia:** `upsert` vuelve a leer los chunks y solo procesa los que siguen `pending` o `failed`; un mensaje repetido no duplica vectores porque el ID es determinista ([[Contrato_Pinecone]]). `ai_scoring` no crea un análisis nuevo si ya hay uno vigente para ese documento. `ai_scoring` también **descarta** el mensaje si el tenant o el candidato ya no existen: reintentarlo solo daría `ForeignKeyViolation`.
- **Backoff ante 429 (`RateLimited`):** si el proveedor de IA responde saturado, el router **primero prueba con el otro proveedor** ([[ADR_15_Proveedor_IA_Multi]]); solo si los dos están agotados el handler corta el lote y el bucle **pausa la cola 60 s**. Los mensajes vuelven solos al vencer su visibilidad. Sin esto, un lote de 10 mensajes quemaba 3 reintentos del gateway por mensaje: con 12 CVs se midieron **38 llamadas fallidas** contra la cuota ([[Planes_y_Limites]]).
- **Aislamiento entre colas:** un error al leer una cola (por ejemplo `PoolTimeout`) se registra y se reintenta, y `asyncio.gather` usa `return_exceptions`. Antes, un fallo en cualquiera de las cuatro **mataba el proceso entero** y dejaba todo sin consumidor.
- **Registrar un fallo nunca puede tumbar al handler.** `ai_scoring` descarta el mensaje si el tenant no existe, pero ese chequeo pasa **antes** de llamar a la IA: si el tenant se borra mientras la llamada está en vuelo, el insert en [[Tabla_AI_Requests]] falla con `ForeignKeyViolation`, la excepción sube al runner y el mensaje **se reintenta para siempre**. Por eso el `log_failure` del worker va dentro de su propio try/except, igual que el de `api/ai.py`. Medido el 2026-09-16 con el teardown de los tests borrando tenants en paralelo ([[Bitacora_feature-ai-multi-provider]]).
- **Sin Pinecone configurado** el handler marca los chunks `failed` con `sync_error` y archiva el mensaje: no reintenta indefinidamente en desarrollo.

## Seguridad
- Las colas **no** se exponen por la API (`pgmq_public` desactivado).
- Solo se leen con `DATABASE_URL`.
- Los triggers encolan con funciones `security definer` en `private`.

Ver [[Pipeline_Vectorial]] · [[Flujo_Emails]] · [[Cron_y_Retencion]]
