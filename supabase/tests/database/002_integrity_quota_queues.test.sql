-- =============================================================================
-- 002_integrity_quota_queues.test.sql
-- FKs compuestas, CHECKs, cuota atómica, guard de owner, triggers de pipeline,
-- colas pgmq, auditoría sin PII, RESTRICT de suscripción, RLS al 100 %.
-- Revisión 2026-09-15: tope de retención del plan (R28) y expires_at explícito del backend (R27).
-- Nota: memory/12-Verificacion/Checklist_Verificacion.md
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(34);

-- ── Setup (postgres) ─────────────────────────────────────────────────────────
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'owner1@t.test', '{"signup_intent":"organization"}'),
  ('44444444-4444-4444-8444-444444444444', 'owner2@t.test', '{"signup_intent":"organization"}');

insert into public.tenants (id, name, subdomain, kind, created_by) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Tenant Starter', 'tenant-starter', 'organization', '11111111-1111-4111-8111-111111111111'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Tenant Agency',  'tenant-agency',  'organization', '44444444-4444-4444-8444-444444444444');
insert into public.tenant_branding (tenant_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.tenant_settings (tenant_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.tenant_memberships (tenant_id, user_id, role, status, joined_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'owner', 'active', now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '44444444-4444-4444-8444-444444444444', 'owner', 'active', now());

-- T2 con plan agency ANTES de crear candidatos (retención ilimitada)
insert into public.subscriptions (tenant_id, plan_id, status) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'agency', 'active');

insert into public.candidates (id, tenant_id, full_name, email) values
  ('c1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Candidata Starter', 'c1@x.test'),
  ('c2000000-0000-4000-8000-000000000002', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Candidato Agency',  'c2@x.test');

insert into public.email_templates (id, tenant_id, template_key, locale, subject, body_text) values
  ('f2000000-0000-4000-8000-000000000002', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'rejection', 'es', 'Asunto T2', 'Cuerpo T2');

-- ── Integridad referencial y CHECKs ──────────────────────────────────────────
select throws_ok(
  $$insert into public.candidate_analyses (tenant_id, candidate_id, prompt_template_id, inferred_role, score, summary, fit_tier, threshold_snapshot)
    select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c2000000-0000-4000-8000-000000000002', pt.id, 'x', 50, 'x', 'medium', 70
    from platform.prompt_templates pt where pt.feature = 'cv_scoring' and pt.version = 2$$,
  '23503', null, 'FK compuesta: análisis de T1 no puede apuntar a candidato de T2 (incluso como postgres)');

select throws_ok(
  $$insert into public.candidate_documents (tenant_id, candidate_id, storage_path, original_filename, size_bytes, sha256)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1000000-0000-4000-8000-000000000001',
            'otro-tenant/cv.pdf', 'cv.pdf', 100, repeat('a', 64))$$,
  '23514', null, 'storage_path debe empezar con {tenant_id}/{candidate_id}/');

select throws_ok(
  $$insert into public.email_messages (tenant_id, template_id, to_email, subject_rendered, body_html_rendered)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'f2000000-0000-4000-8000-000000000002', 'x@y.test', 's', 'b')$$,
  '23503', null, 'email_messages no puede usar plantilla de otro tenant (R25)');

-- ── Cuota atómica ────────────────────────────────────────────────────────────
select is(private.consume_quota('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'twin_messages'), true,  'starter twin 1/3');
select is(private.consume_quota('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'twin_messages'), true,  'starter twin 2/3');
select is(private.consume_quota('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'twin_messages'), true,  'starter twin 3/3');
select is(private.consume_quota('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'twin_messages'), false, 'starter twin agotado (4/3)');
select is(private.consume_quota('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'comparisons'),   false, 'starter: Versus deshabilitado');
select is((select used from public.usage_counters
            where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and metric = 'twin_messages'),
          3, 'el contador queda exactamente en el límite');
select is(private.consume_quota('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'comparisons'), true, 'agency: Versus habilitado');
select is(private.tenant_plan_id('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'), 'agency', 'plan vigente de T2 = agency');

-- ── Guard de último owner ────────────────────────────────────────────────────
select throws_ok(
  $$delete from public.tenant_memberships
    where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and user_id = '11111111-1111-4111-8111-111111111111'$$,
  '23514', null, 'no se puede quitar al último owner activo (R5)');

-- ── Retención ────────────────────────────────────────────────────────────────
select ok((select expires_at from public.candidates where id = 'c1000000-0000-4000-8000-000000000001') is not null,
          'starter: el candidato recibe expires_at (25 días)');
select is((select expires_at from public.candidates where id = 'c2000000-0000-4000-8000-000000000002'), null,
          'agency: el candidato no expira (R11)');

-- R28: el plan vigente es el tope; el tenant solo puede acortar la retención
update public.tenant_settings set data_retention_days = 3650 where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
insert into public.candidates (id, tenant_id, full_name) values
  ('c3000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Starter pide 3650 días');
select is((select expires_at - created_at from public.candidates where id = 'c3000000-0000-4000-8000-000000000003'),
          interval '25 days', 'R28: starter no puede ampliar la retención de su plan (3650 → 25 días)');

update public.tenant_settings set data_retention_days = 5 where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
insert into public.candidates (id, tenant_id, full_name) values
  ('c4000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Starter pide 5 días');
select is((select expires_at - created_at from public.candidates where id = 'c4000000-0000-4000-8000-000000000004'),
          interval '5 days', 'R28: el tenant sí puede acortar la retención del plan (5 días)');

update public.tenant_settings set data_retention_days = 10 where tenant_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
insert into public.candidates (id, tenant_id, full_name) values
  ('c5000000-0000-4000-8000-000000000005', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Agency pide 10 días');
select is((select expires_at - created_at from public.candidates where id = 'c5000000-0000-4000-8000-000000000005'),
          interval '10 days', 'R28: con plan ilimitado vale la retención del tenant (10 días)');

insert into public.candidates (id, tenant_id, full_name, expires_at) values
  ('c6000000-0000-4000-8000-000000000006', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Migrado por ETL', '2030-01-01 00:00:00+00');
select is((select expires_at from public.candidates where id = 'c6000000-0000-4000-8000-000000000006'),
          '2030-01-01 00:00:00+00'::timestamptz, 'R27: el backend o el ETL conservan un expires_at explícito');

-- ── Pipeline (R1) ────────────────────────────────────────────────────────────
select is((select count(*)::int from public.candidate_stage_events
            where candidate_id = 'c1000000-0000-4000-8000-000000000001' and reason = 'created'),
          1, 'el trigger registra el evento created');

update public.candidates set pipeline_stage = 'interview' where id = 'c1000000-0000-4000-8000-000000000001';

select is((select count(*)::int from public.candidate_stage_events
            where candidate_id = 'c1000000-0000-4000-8000-000000000001'),
          2, 'el cambio de etapa queda registrado');
select is((select reason from public.candidate_stage_events
            where candidate_id = 'c1000000-0000-4000-8000-000000000001' and to_stage = 'interview'),
          'manual', 'motivo por defecto = manual');

-- ── Análisis vigente (R21) ───────────────────────────────────────────────────
insert into public.candidate_analyses (tenant_id, candidate_id, prompt_template_id, inferred_role, score, summary, fit_tier, threshold_snapshot)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1000000-0000-4000-8000-000000000001', pt.id, 'Frontend', 40, 'v1', 'low', 70
from platform.prompt_templates pt where pt.feature = 'cv_scoring' and pt.version = 2;

insert into public.candidate_analyses (tenant_id, candidate_id, prompt_template_id, inferred_role, score, summary, fit_tier, threshold_snapshot)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1000000-0000-4000-8000-000000000001', pt.id, 'Frontend', 75, 'v2', 'high', 70
from platform.prompt_templates pt where pt.feature = 'cv_scoring' and pt.version = 2;

select is((select count(*)::int from public.candidate_analyses
            where candidate_id = 'c1000000-0000-4000-8000-000000000001' and is_current),
          1, 'solo un análisis vigente por candidato');
select is((select count(*)::int from public.candidate_analyses
            where candidate_id = 'c1000000-0000-4000-8000-000000000001'),
          2, 'el histórico de análisis se conserva');

-- ── Borrado de candidato: cola + cascada + auditoría sin PII ─────────────────
delete from public.candidates where id = 'c1000000-0000-4000-8000-000000000001';

select is((select count(*)::int from pgmq.q_vector_sync
            where message ->> 'op' = 'delete_prefix'
              and message ->> 'candidate_id' = 'c1000000-0000-4000-8000-000000000001'),
          1, 'borrar candidato encola delete_prefix en vector_sync');
select is((select count(*)::int from public.candidate_analyses
            where candidate_id = 'c1000000-0000-4000-8000-000000000001'),
          0, 'la cascada elimina los análisis');
select is((select count(*)::int from public.audit_logs
            where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and action = 'candidates.delete'),
          1, 'el borrado queda auditado');
select ok(not coalesce((select (changes -> 'old') ? 'full_name' from public.audit_logs
                         where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and action = 'candidates.delete'), true),
          'la auditoría excluye PII del candidato');

-- ── Subdominios y consistencia de tenants ────────────────────────────────────
select throws_ok(
  $$insert into public.tenants (name, subdomain) values ('Reservado', 'admin')$$,
  '23514', null, 'subdominio reservado rechazado por trigger');

-- ── Suscripción RESTRICT y purga de tenant ───────────────────────────────────
select throws_ok(
  $$delete from public.tenants where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$,
  '23503', null, 'RESTRICT: un tenant con suscripción no se borra');

delete from public.subscriptions where tenant_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

select lives_ok(
  $$delete from public.tenants where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$,
  'sin suscripción el tenant se borra en cascada (el guard de owner lo permite)');
select is((select count(*)::int from pgmq.q_vector_sync
            where message ->> 'op' = 'delete_namespace'
              and message ->> 'tenant_id' = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
          1, 'borrar tenant encola delete_namespace');
select is((select count(*)::int from pgmq.q_vector_sync
            where message ->> 'op' = 'delete_prefix'
              and message ->> 'tenant_id' = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
          0, 'no se encola delete_prefix por candidatos de un tenant borrado (R12)');

select throws_ok(
  $$update public.tenants set status = 'pending_deletion' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  '23514', null, 'pending_deletion exige deleted_at');

-- ── RLS al 100 % ─────────────────────────────────────────────────────────────
select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
          0, 'RLS activa en todas las tablas de public');

select * from finish();
rollback;
