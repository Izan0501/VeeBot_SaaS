---
tipo: hallazgo
dominio: operacion
severidad: media
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, retencion, gdpr]
---

# H12 · Retención de datos incompleta

## Evidencia
- `cleanup_expired_candidates` borra candidatos de más de 25 días (`services.py:243-286`); el README dice 30 (`README.md:203`).
- No borra `chats`, `twins_chat` ni los PDFs de `server/uploads/` (se guardan en `candidates.py:68-71` y nunca se eliminan).
- Pinecone queda con huérfanos ([[H06_Vectores_Huerfanos]]).

## Resolución en el modelo
- `expires_at` según el plan o el tenant.
- pg_cron + cascadas + cola `storage_cleanup` ([[Cron_y_Retencion]], [[Colas_pgmq]]).
