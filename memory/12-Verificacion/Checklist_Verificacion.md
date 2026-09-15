---
tipo: verificacion
dominio: verificacion
estado: verificado-local
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, verificacion, pgtap, checklist]
---

# ✅ Checklist de verificación

> Última verificación: **2026-09-15**, en local con Supabase CLI 2.117.0, PG 17.6.1.167 y OrbStack.

## Local (Supabase CLI)
- [x] `supabase start` levanta el stack. OrbStack tiende a detenerse solo: ejecutar `orb start` antes.
- [x] `supabase db reset` aplica las **15 migraciones** sin errores, más `seed.sql` ([[Migraciones_SQL]]).
- [x] `supabase test db`: **67/67 aserciones OK** (001: 37 · 002: 30).
- [x] `supabase db lint`: *No schema errors found* en `extensions`, `platform`, `private` y `public`.
- [x] RLS activa en el 100 %: 27 tablas de `public` y 5 de `platform`.
- [x] Revisión del catálogo en lugar de los advisors:
  - Solo 4 funciones `security definer` en `public`, las previstas: `accept_invitation`, `consume_quota`, `create_organization_tenant`, `get_tenant_branding`.
  - Todas las funciones de `public` y `private` tienen `search_path` fijo.
  - `anon` solo puede ejecutar `get_tenant_branding` y no tiene ningún GRANT de escritura.
- [ ] **Advisors de Supabase (Splinter) sobre un proyecto en la nube.** Pendiente: requiere enlazar un proyecto. Excepciones esperadas: `get_tenant_branding`, `create_organization_tenant`, `accept_invitation`.

## Matriz cross-tenant (pgTAP 001)
- [x] B1 no ve ni modifica nada de T1: candidatos, análisis, vista, plantillas, logs de IA y tenant.
- [x] A2 (recruiter) no ve las conversaciones ni los mensajes de A1.
- [x] A3 (viewer) lee el pool, pero no puede crear candidatos.
- [x] Ningún `authenticated` inserta en `candidate_analyses`, `ai_messages`, `usage_counters` ni `candidate_stage_events`.
- [x] No se puede mover `tenant_id` ni alterar `expires_at` (GRANT por columna).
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
- [x] Pipeline: evento `created` y cambio de etapa con `reason = manual`.
- [x] Un solo análisis `is_current` y el histórico se conserva.
- [x] Borrar un candidato encola `delete_prefix`, borra en cascada y audita **sin PII**.
- [x] Borrar un tenant encola `delete_namespace` y no `delete_prefix` (R12); RESTRICT mientras haya suscripción.
- [x] `pending_deletion` sin `deleted_at` falla; los subdominios reservados se rechazan.

## Extremo a extremo con GoTrue real (API local)
- [x] Signup: tenant personal y JWT con `app_metadata.active_tenant_id` y `tenant_role = owner` (hook).
- [x] REST con token: 1 tenant visible, `v_candidate_list` vacía.
- [x] `rpc/consume_quota` con token de usuario → `42501 permission denied`.
- [x] `POST candidate_analyses` con token de usuario → `42501`.
- [x] `rpc/create_organization_tenant`; al volver a iniciar sesión, los claims apuntan a la organización.
- [x] `anon`: `rpc/get_tenant_branding` OK, `plans` OK, `candidates` → `42501`.

## Rendimiento (10k candidatos con RLS + 10k de otro tenant)
- [x] `v_candidate_list`, lista completa ordenada por score: **15,1 ms**.
- [x] Top 50 por score: **13,4 ms**.
- [x] Página de 50 por fecha: **13,3 ms**.
- Antes del refinamiento R26 (LATERAL por fila): ~65 ms ([[Vista_Candidate_List]]).

## Inventario aplicado
27 tablas en `public` · 5 en `platform` · 50 políticas en `public` · 5 políticas en Storage · 126 índices · 25 triggers · 5 jobs de cron · 4 colas · 2 planes · 10 entitlements · 5 prompts (4 activos) · 3 plantillas del sistema · 11 subdominios reservados · 1 índice vectorial · 2 buckets.
