---
tipo: adr
dominio: tenancy
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, configuracion]
---

# ADR-09 · Umbral y auto-rechazo por tenant

## Contexto
Hoy `users.settings.min_score` y `auto_reject` se configuran por usuario ([[Mongo_users]]). Con el pool compartido ([[ADR_04_Visibilidad_Pool_Chats_Privados]]), cada reclutador vería estados distintos para el mismo candidato.

## Decisión
[[Tabla_Tenant_Settings]] guarda `min_score_threshold`, `medium_band_width`, `auto_reject_enabled`, `ai_niche`, `data_retention_days`, `default_locale`, `email_from_name` y `email_reply_to`.

## Consecuencias
- Cada análisis guarda `threshold_snapshot`, que sirve de auditoría si luego cambia el umbral ([[Flujo_Scoring]]).
- `ai_niche` (hoy sin uso) pasa a ser variable de los prompts ([[Tabla_Prompt_Templates]]).

## Relacionado
[[Mongo_tenants]] · [[Cron_y_Retencion]]
