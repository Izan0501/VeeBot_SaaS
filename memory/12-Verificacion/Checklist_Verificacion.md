---
tipo: verificacion
dominio: verificacion
estado: verificado-local
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-15
tags: [veebot, verificacion, pgtap, checklist]
---

# ✅ Checklist de verificación

> Última verificación: **2026-09-15**, después de la revisión post-suspensión, en local con Supabase CLI 2.117.0, PG 17.6 y OrbStack. Rama `fix/db-review-hardening` ([[Ramas_Git]]).

## Revisión post-suspensión (2026-09-15)
- [x] Git:
  - El usuario integró `refactor/db-structure` en `dev` (`0cfba2f`, merge `92fd52d`).
  - Las correcciones de la revisión están en `fix/db-review-hardening`, sin commits del agente.
- [x] Las sentencias de `supabase_migrations.schema_migrations` coinciden con los archivos: la suspensión no dejó migraciones a medias.
- [x] Bóveda: frontmatter completo, 0 enlaces rotos, 0 notas huérfanas, 0 secretos y `.obsidian/*.json` válidos.
- [x] Cada columna de la base está documentada en su nota de tabla (contraste automático).
- [x] Cada política, trigger, función e índice explícito aparece nombrado en la bóveda ([[Inventario_Catalogo]]).
- [x] Fallos encontrados y corregidos en la migración `20260915120000_review_hardening.sql` ([[Bitacora_refactor-db-structure]]):
  - 🔁 R27: columnas de INSERT en candidatos.
  - 🔁 R28: tope de retención del plan.
  - 🔁 R29: sin alta directa de miembros.
  - 🔁 R30: autoría de plantillas.

## Local (Supabase CLI)
- [x] `supabase start` levanta el stack. OrbStack tiende a detenerse solo: ejecutar `orb start` antes.
- [x] `supabase db reset` aplica las **16 migraciones** sin errores, más `seed.sql` ([[Migraciones_SQL]]).
- [x] `supabase test db`: **77/77 aserciones OK** (001: 43 · 002: 34).
- [x] `supabase db lint`: *No schema errors found* en `extensions`, `platform`, `private` y `public`.
- [x] RLS activa en el 100 %: 27 tablas de `public` y 5 de `platform`.
- [x] Revisión del catálogo en lugar de los advisors:
  - Solo 4 funciones `security definer` en `public`, las previstas: `accept_invitation`, `consume_quota`, `create_organization_tenant`, `get_tenant_branding`.
  - Todas las funciones de `public` y `private` tienen `search_path` fijo.
  - `anon` solo puede ejecutar `get_tenant_branding` y no tiene ningún GRANT de escritura.
  - `authenticated` inserta en `candidates` solo `id, tenant_id, full_name, email, phone, source, pipeline_stage, uploaded_by`, y no tiene INSERT en `tenant_memberships`.
- [ ] **Advisors de Supabase (Splinter) sobre un proyecto en la nube.** Pendiente: requiere enlazar un proyecto. Excepciones esperadas: `get_tenant_branding`, `create_organization_tenant`, `accept_invitation`.
- [x] **Test de comportamiento de las políticas de Storage** (2026-09-15, `server/tests/test_integrations_supabase.py` en `refactor/backend-supabase-data-layer`):
  - En `cvs` solo escribe el backend y solo leen los miembros del tenant.
  - En `tenant-assets` solo sube el owner/admin en su carpeta, sin SVG.
  - Funcionan la URL firmada y la pública ([[Storage_Buckets_y_Politicas]]).

## Matriz cross-tenant (pgTAP 001)
- [x] B1 no ve ni modifica nada de T1: candidatos, análisis, vista, plantillas, logs de IA y tenant.
- [x] A2 (recruiter) no ve las conversaciones ni los mensajes de A1.
- [x] A3 (viewer) lee el pool, pero no puede crear candidatos.
- [x] Ningún `authenticated` inserta en `candidate_analyses`, `ai_messages`, `usage_counters` ni `candidate_stage_events`.
- [x] No se puede mover `tenant_id` ni alterar `expires_at` con UPDATE (GRANT por columna).
- [x] 🔁 R27: tampoco se puede fijar `expires_at` ni `created_at` al insertar.
- [x] 🔁 R29: un owner no puede dar de alta miembros sin invitación, y `accept_invitation` sigue creando la membership con el rol de la invitación.
- [x] 🔁 R30: `updated_by` de una plantilla queda con el usuario autenticado aunque el cliente envíe otro.
- [x] `anon` no ve candidatos; lee `plans`; obtiene branding de organizaciones pero no de tenants personales.
- [x] Suspender una membresía corta el acceso al instante.
- [x] El signup crea un tenant personal; `signup_intent` organization/invited no lo crea.
- [x] La RPC `create_organization_tenant` funciona y rechaza subdominios reservados.

## Integridad y lógica (pgTAP 002)
- [x] Una FK compuesta cruzada falla **incluso como postgres**.
- [x] CHECK de `storage_path` por carpeta; trigger que valida el tenant de la plantilla de email.
- [x] `consume_quota` en starter: `twin_messages` devuelve true ×3 y luego false; `comparisons` devuelve false; en agency, `comparisons` devuelve true.
- [x] `guard_last_owner` bloquea quitar al último owner y permite la cascada al borrar el tenant.
- [x] Retención: starter recibe `expires_at` y agency no.
- [x] 🔁 R28: starter con 3650 días en settings vence a los 25; con 5, a los 5; agency con 10, a los 10.
- [x] 🔁 R27: un `expires_at` explícito del backend o del ETL se conserva.
- [x] Pipeline: evento `created` y cambio de etapa con `reason = manual`.
- [x] Un solo análisis `is_current` y el histórico se conserva.
- [x] Borrar un candidato encola `delete_prefix`, borra en cascada y audita **sin PII**.
- [x] Borrar un tenant encola `delete_namespace` y no `delete_prefix` (R12); RESTRICT mientras haya suscripción.
- [x] `pending_deletion` sin `deleted_at` falla; los subdominios reservados se rechazan.

## Extremo a extremo con GoTrue real (API local)
> Los ítems con 🔁 se corrieron en la revisión, sobre las 16 migraciones. Los demás son de la primera corrida E2E del mismo día; la revisión no tocó esas partes.

- [x] Signup: tenant personal y JWT con `app_metadata.active_tenant_id` y `tenant_role = owner` (hook).
- [x] 🔁 El JWT viene firmado con **ES256** y trae `kid`, así que el backend podrá verificarlo con el JWKS local.
- [x] REST con token: 1 tenant visible, `v_candidate_list` vacía.
- [x] `rpc/consume_quota` con token de usuario → `42501 permission denied`.
- [x] `POST candidate_analyses` con token de usuario → `42501`.
- [x] `rpc/create_organization_tenant`; al volver a iniciar sesión, los claims apuntan a la organización.
- [x] `anon`: `rpc/get_tenant_branding` OK, `plans` OK, `candidates` → `42501`.
- [x] 🔁 R27 por la Data API: `POST /rest/v1/candidates` con `expires_at` o con `created_at` → 403 (`42501`); con las columnas permitidas → 201 y vence a los 25 días.
- [x] 🔁 R29 por la Data API: `POST /rest/v1/tenant_memberships` → 403 (`42501`).

## Rendimiento (10k candidatos con RLS + 10k de otro tenant)
- [x] `v_candidate_list`, lista completa ordenada por score: **15,1 ms**.
- [x] Top 50 por score: **13,4 ms**.
- [x] Página de 50 por fecha: **13,3 ms**.
- Antes del refinamiento R26 (LATERAL por fila): ~65 ms ([[Vista_Candidate_List]]).

## Inventario aplicado
- **Tablas:** 27 en `public` y 5 en `platform`.
- **Políticas:** 49 en `public` y 5 en Storage.
- **Índices:** 137 (126 en `public` + 11 en `platform`): 74 explícitos, 32 PK y 31 UNIQUE.
- **Triggers y funciones:** 26 triggers; 5 funciones en `public` y 21 en `private`.
- **Operación:** 5 jobs de cron y 4 colas.
- **Datos de referencia:** 2 planes · 10 entitlements · 5 prompts (4 activos) · 3 plantillas del sistema · 11 subdominios reservados · 1 índice vectorial · 2 buckets.

Detalle por nombre: [[Inventario_Catalogo]].

> Corrección de la revisión: el inventario anterior decía "126 índices", pero ese número contaba solo `public`.
