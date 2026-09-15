---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, bitacora, git]
---

# 📓 Bitácora de `refactor/db-structure`

## 2026-09-14: análisis y diseño
- Análisis completo de backend (FastAPI), frontend (React), git e infraestructura. No existían esquemas Mongo adjuntos: se infirieron del código.
- Verificación en la documentación de Supabase: Custom Access Token Hook, rendimiento de RLS, importación bcrypt, políticas de Storage, Queues y claves JWT.
- Decisiones confirmadas por el usuario: [[ADR_04_Visibilidad_Pool_Chats_Privados]], esquemas inferidos del código y [[ADR_05_IA_Solo_Backend]].
- **Nota arquitectónica monolítica aprobada** por el usuario; después se atomizó en esta bóveda.

## 2026-09-14: rama y bóveda
- `git merge --ff-only main` en `dev` respondió *Already up to date*: `dev` ya estaba en `bd9b667` ([[H15_Divergencia_Git]] cerrado).
- `git switch -c refactor/db-structure`, sin commits.
- `supabase init` (CLI 2.117.0): `supabase/config.toml` con PG17 y el hook `custom_access_token` activado; `supabase/seed.sql` vacío a propósito.
- `.gitignore`: se ignoran `memory/.obsidian/workspace*.json` y `memory/.trash/`.
- Bóveda `memory/` creada: `.obsidian` (grafo con colores por carpeta, plantillas, marcadores) y notas atómicas ([[MOC_VeeBot]]).

## 🔁 Refinamientos de implementación (respecto de la nota aprobada)
| ID | Cambio | Nota |
|---|---|---|
| R1 | El historial de etapas lo escribe solo un trigger (sin INSERT de clientes) | [[Tabla_Candidate_Stage_Events]] |
| R2 | Wrapper `public.consume_quota`, ejecutable solo por `service_role` | [[Cuota_Atomica]] |
| R3 | Subdominio `u-<12 hex>` para tenants personales | [[ADR_02_Tenant_Obligatorio]] |
| R4 | Máximo 5 tenants organización por owner | [[Auth_Hook_y_RPCs]] |
| R5 | `guard_last_owner` permite la cascada al borrar el tenant | [[Tabla_Tenant_Memberships]] |
| R9 | Sin entitlement definido, `consume_quota` devuelve `false` | [[Tabla_Plan_Entitlements]] |
| R11 | Plan con retención null = sin expiración | [[Cron_y_Retencion]] |
| R12 | No se encola `delete_prefix` si el tenant se está borrando | [[Tabla_Candidatos]] |
| R20 | GRANT por columna en `candidates` | [[RLS_Base_y_Grants]] |
| R21 | Trigger que baja el `is_current` del análisis anterior | [[Tabla_Candidate_Analyses]] |
| R23 | Event trigger `ensure_rls` | [[RLS_Base_y_Grants]] |
| R24 | Prompt `cv_scoring` v1 (llama, legacy) para análisis migrados | [[Tabla_Prompt_Templates]] |
| R25 | Trigger que valida el tenant de la plantilla en `email_messages` | [[Tabla_Email_Messages]] |
| — | `platform.vector_indexes` pasa a la migración de candidatos; FKs triples documento/análisis ↔ candidato | [[Relaciones_y_Cascadas]] |

## 2026-09-15: migraciones y tests escritos
- Se escribieron las 15 migraciones y los 2 archivos pgTAP (67 aserciones) ([[Migraciones_SQL]]).
- Refinamientos adicionales incorporados:
  - SVG excluido de `tenant-assets` ([[Storage_Buckets_y_Politicas]]).
  - Un miembro puede abandonar su tenant ([[RLS_Matriz]]).
  - Solo un owner modifica filas de owners.
  - `private.purge_pending_tenants()` para el cron `tenant_purge`.
  - Los planes inactivos no se muestran a anon.
- Primer intento de `supabase start` (servicios mínimos): **falló** porque se cayó el daemon de Docker (socket de OrbStack ausente). Las imágenes ya estaban en caché.

## 2026-09-15: verificación local ✅
- `orb start` (OrbStack estaba detenido) y `supabase start` con servicios mínimos: las 15 migraciones se aplicaron al primer intento.
- `supabase test db`: **67/67**. `supabase db lint`: sin errores.
- Revisión del catálogo:
  - RLS al 100 % (27 tablas en `public`, 5 en `platform`).
  - 4 funciones `security definer` públicas, las esperadas.
  - `search_path` fijo en todas las funciones.
  - `anon` sin escritura.
  - 5 jobs de cron y 4 colas.
- **Extremo a extremo con GoTrue:**
  - Signup → tenant personal + claims del hook.
  - RLS por REST.
  - `consume_quota` y la escritura de análisis devuelven 42501 al usuario.
  - La RPC de organización actualiza los claims al volver a iniciar sesión.
  - `anon` solo accede a branding y planes.
- **Rendimiento:** con LATERAL por fila, `v_candidate_list` tardaba ~65 ms con 10k candidatos. **🔁 R26:** se reescribió con joins agrupados (editando la migración 9, que aún no estaba mergeada) → 15,1 ms la lista completa y 13,4 ms el top 50. Luego `db reset` + tests otra vez en 67/67.
- **Obsidian:** el usuario abrió la bóveda (cambió `.obsidian/*`); los cambios se respetan.
- Archivos de la rama:
  - `.gitignore` (modificado)
  - `memory/` (111 notas `.md` + `.obsidian`)
  - `supabase/` (`config.toml`, `seed.sql`, 15 migraciones, 2 tests)
  - **Sin commits.**

## Pendiente
- Advisors de Supabase sobre un proyecto en la nube, cuando se enlace ([[Checklist_Verificacion]]).
- Decisiones de producto: límites de starter y exportación ([[Planes_y_Limites]]).
- Integración, en ramas separadas ([[Ramas_Git]]): `refactor/backend-supabase-data-layer`, `feature/supabase-auth-integration`, `refactor/ai-gateway-backend`, `feature/vector-chunking-rag`.
- ETL de los datos de Mongo ([[ETL_Runbook]]).
- `supabase stop` cuando no se use el stack local.
