---
tipo: bitacora
dominio: git
estado: vigente
rama: fix/db-review-hardening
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
| R26 | `v_candidate_list` con joins agrupados en vez de LATERAL por fila | [[Vista_Candidate_List]] |
| R27 | GRANT INSERT por columna en `candidates`: el cliente no fija `expires_at`, `created_at`, `stage_changed_at`, `updated_at` ni `legacy_mongo_id` | [[Tabla_Candidatos]] |
| R28 | El plan vigente es el tope de la retención; el tenant solo puede acortarla (corrige R11) | [[Cron_y_Retencion]] |
| R29 | Sin INSERT directo en `tenant_memberships`: las altas van solo por RPC o trigger | [[Tabla_Tenant_Memberships]] |
| R30 | Trigger que fija `email_templates.updated_by` con `auth.uid()` | [[Tabla_Plantillas_Email]] |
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

## 2026-09-15: revisión post-suspensión (`fix/db-review-hardening`)
**Pedido:** revisar todo lo hecho, porque el equipo estuvo suspendido, antes de empezar con el backend.

**Chequeos (solo lectura)**
- Las sentencias de `supabase_migrations.schema_migrations` coincidían con los 15 archivos, y el último reset era posterior a la última edición. La suspensión no dejó nada a medias.
- Bóveda íntegra: 111 notas, frontmatter completo, 0 enlaces rotos, 0 secretos y todas las columnas de la base documentadas.
- Desfases menores:
  - El inventario decía 126 índices (solo `public`; en total son 137).
  - Cuatro notas tenían `actualizado` viejo.
  - Los estados no seguían el protocolo.

**Fallos encontrados (🔁 R27–R30)**
- R27: por la Data API, un usuario podía insertar candidatos con su propio `expires_at` o `created_at` y evitar la retención del plan.
- R28: `tenant_settings.data_retention_days` pisaba al plan (R11), así que un owner o admin de starter podía extender la retención de 25 días.
- R29: owner/admin podían dar de alta en su tenant a cualquier usuario sin invitación.
- R30: `email_templates.updated_by` se podía falsificar.

**Git durante la revisión**
- El usuario commiteó `refactor/db-structure` (`0cfba2f`) y la integró en `dev` (`92fd52d`) con el estado anterior a la revisión.
- Decisiones del usuario:
  - Las correcciones van en la rama nueva `fix/db-review-hardening`, creada con `git switch -c` desde `dev`.
  - Van en una **migración nueva**, porque las integradas no se editan. Las migraciones 10 y 11 se restauraron a lo integrado.

**Cambios**
- `supabase/migrations/20260915120000_review_hardening.sql` (R27–R30).
- pgTAP: 001 pasa a 43 aserciones y 002 a 34.
- Notas:
  - R27–R30 documentados en las notas de tablas, seguridad y retención.
  - Nuevas: [[Inventario_Catalogo]], generada desde el catálogo, y [[H19_Runtime_Python_Divergente]].
  - Estado `verificado-local` en las notas con migración.
  - Actualizadas: protocolo, planes, ramas, stack, MOC, checklist y Migraciones_SQL.

**Verificación**
- `supabase db reset` con 16 migraciones → `supabase test db` **77/77** → `supabase db lint` sin errores.
- E2E con GoTrue:
  - JWT ES256 con `kid`.
  - Por la Data API, `expires_at`/`created_at` en candidatos y la alta directa de membresía devuelven 403 (`42501`).
  - Un candidato válido devuelve 201 y vence a los 25 días.
- El catálogo coincide con los archivos (16/16), las columnas con las notas, y todas las políticas, triggers, funciones e índices figuran en la bóveda.

**Decisiones para el backend (usuario, 2026-09-15)**
- Sin producción: los fixes del código Mongo se absorben en la reescritura.
- `refactor/backend-supabase-data-layer` sale de `dev` cuando el usuario integre esta rama.
- Auth con proxy temporal en FastAPI.
- IA del frontend en `refactor/ai-gateway-backend`, apilada sobre la del backend ([[Ramas_Git]]).

## Pendiente
- El usuario integra `fix/db-review-hardening` en `dev`.
- Backend: `refactor/backend-supabase-data-layer` según el plan aprobado ([[Ramas_Git]] · [[Backend_Endpoints]] · [[Integridad_Service_Role]]).
- Advisors de Supabase sobre un proyecto en la nube y test de comportamiento de las políticas de Storage ([[Checklist_Verificacion]]).
- Decisiones de producto: límites de starter, exportación y retención al bajar de plan ([[Planes_y_Limites]]).
- ETL de los datos de Mongo ([[ETL_Runbook]]).
- `supabase stop` cuando no se use el stack local.
