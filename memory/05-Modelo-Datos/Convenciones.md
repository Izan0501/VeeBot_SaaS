---
tipo: modelo
dominio: modelo-datos
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, convenciones, sql]
---

# 📐 Convenciones del modelo

| Tema | Regla |
|---|---|
| PK | `uuid default gen_random_uuid()`. Tablas de alto volumen: `bigint generated always as identity` ([[Tabla_AI_Messages]], [[Tabla_Candidate_Stage_Events]], [[Tabla_Audit_Logs]], [[Tabla_Email_Events]], [[Tabla_Comparison_Advantages]], webhooks, contacto) |
| Tiempo | Siempre `timestamptz`; `created_at default now()`; `updated_at` mantenido por el trigger `extensions.moddatetime(updated_at)` |
| Tenancy | `tenant_id uuid not null` en todas las tablas de negocio; los índices empiezan por `tenant_id` |
| Integridad | Tablas padre con `unique (tenant_id, id)`; FKs compuestas; `on delete set null (col)` ([[ADR_06_FKs_Compuestas]]) |
| Emails y subdominios | `extensions.citext`; CHECK de formato `^[^@\s]+@[^@\s]+\.[^@\s]+$` |
| Colores | CHECK `^#(?:[0-9a-fA-F]{3}){1,2}$` |
| Locale | CHECK `^[a-z]{2}(-[A-Z]{2})?$` |
| Hashes | sha256 en hex; CHECK `^[0-9a-f]{64}$` |
| Búsqueda | `pg_trgm` (GIN) sobre `candidates.full_name` |
| Enums | Estados del sistema en [[Enums]]; los catálogos que pueden variar usan `text` + CHECK |
| Texto grande | `candidate_documents.extracted_text` nunca se lee en listados: usar [[Vista_Candidate_List]] |
| Migración | `legacy_mongo_id text unique` en `tenants`, `profiles`, `candidates` y `ai_conversations`; se elimina tras el cutover ([[ETL_Runbook]]) |
| API | Fechas en ISO 8601 ([[H14_Fechas_Sin_Anio]]) |

## Toda tabla nueva en `public` debe tener
1. `alter table … enable row level security` (además hay un event trigger `ensure_rls` de respaldo, ver [[RLS_Base_y_Grants]]).
2. Revocar todo a `anon` y `authenticated` y conceder lo mínimo: en `config.toml`, `auto_expose_new_tables` no está definido y por defecto vale `true`.
3. Políticas según [[RLS_Matriz]] e índices en las columnas que usan ([[Indices]]).
4. Nota `Tabla_*` actualizada **antes** de la migración ([[Protocolo_Agente]]).
