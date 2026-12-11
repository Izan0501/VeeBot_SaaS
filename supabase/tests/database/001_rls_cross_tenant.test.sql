-- =============================================================================
-- 001_rls_cross_tenant.test.sql
-- Matriz cross-tenant: aislamiento absoluto entre tenants, chats privados,
-- solo-backend para artefactos IA, anon mínimo, revocación inmediata.
-- Revisión 2026-09-15: columnas de INSERT en candidatos (R27), altas de miembros
-- solo por invitación (R29) y autoría de plantillas (R30).
-- Nota: memory/12-Verificacion/Checklist_Verificacion.md · memory/06-Seguridad/RLS_Matriz.md
-- Usuarios: A1 owner T1 · A2 recruiter T1 · A3 viewer T1 · B1 owner T2 · F1 free (personal)
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(43);

-- ── Setup (postgres) ─────────────────────────────────────────────────────────
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'a1@t1.test',     '{"signup_intent":"organization","full_name":"A1 Owner"}'),
  ('22222222-2222-4222-8222-222222222222', 'a2@t1.test',     '{"signup_intent":"invited","full_name":"A2 Recruiter"}'),
  ('33333333-3333-4333-8333-333333333333', 'a3@t1.test',     '{"signup_intent":"invited","full_name":"A3 Viewer"}'),
  ('44444444-4444-4444-8444-444444444444', 'b1@t2.test',     '{"signup_intent":"organization","full_name":"B1 Owner"}'),
  ('55555555-5555-4555-8555-555555555555', 'free@solo.test', '{"full_name":"Free User"}');

-- 1-4: trigger de signup
select is(
  (select count(*)::int
     from public.tenant_memberships m
     join public.tenants t on t.id = m.tenant_id
    where m.user_id = '55555555-5555-4555-8555-555555555555' and m.role = 'owner' and t.kind = 'personal'),
  1, 'signup sin intent crea tenant personal con owner');

select ok(
  exists (select 1 from public.tenants t
           where t.created_by = '55555555-5555-4555-8555-555555555555'
             and t.subdomain::text = 'u-555555555555'),
  'tenant personal con subdominio u-<12 hex>');

select is(
  (select count(*)::int from public.tenant_memberships where user_id = '11111111-1111-4111-8111-111111111111'),
  0, 'signup_intent organization no crea tenant personal');

select is(
  (select count(*)::int from public.profiles where id in (
     '11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222',
     '33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444',
     '55555555-5555-4555-8555-555555555555')),
  5, 'el trigger crea un profile por usuario');

insert into public.tenants (id, name, subdomain, kind, created_by) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Tenant Uno', 'tenant-uno', 'organization', '11111111-1111-4111-8111-111111111111'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Tenant Dos', 'tenant-dos', 'organization', '44444444-4444-4444-8444-444444444444');
insert into public.tenant_branding (tenant_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.tenant_settings (tenant_id) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.tenant_memberships (tenant_id, user_id, role, status, joined_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'owner',     'active', now()),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '22222222-2222-4222-8222-222222222222', 'recruiter', 'active', now()),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '33333333-3333-4333-8333-333333333333', 'viewer',    'active', now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '44444444-4444-4444-8444-444444444444', 'owner',     'active', now());

insert into public.candidates (id, tenant_id, full_name, email, uploaded_by) values
  ('c1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Candidata T1', 'c1@x.test', '11111111-1111-4111-8111-111111111111'),
  ('c2000000-0000-4000-8000-000000000002', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Candidato T2', 'c2@x.test', '44444444-4444-4444-8444-444444444444');

insert into public.candidate_analyses (tenant_id, candidate_id, prompt_template_id, inferred_role, score, summary, fit_tier, threshold_snapshot)
select x.tenant_id, x.candidate_id, pt.id, 'Backend Developer', 80, 'Resumen', 'high', 70
from platform.prompt_templates pt
cross join (values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid, 'c1000000-0000-4000-8000-000000000001'::uuid),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid, 'c2000000-0000-4000-8000-000000000002'::uuid)
) as x(tenant_id, candidate_id)
where pt.feature = 'cv_scoring' and pt.version = 2;

insert into public.ai_conversations (id, tenant_id, user_id, kind, candidate_id) values
  ('d1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
   '11111111-1111-4111-8111-111111111111', 'digital_twin', 'c1000000-0000-4000-8000-000000000001');
insert into public.ai_messages (tenant_id, conversation_id, role, content) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'd1000000-0000-4000-8000-000000000001', 'user', 'Hola');
insert into public.ai_requests (tenant_id, user_id, feature, model, status) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'digital_twin', 'gemini-2.5-flash', 'succeeded');
insert into public.email_templates (tenant_id, template_key, locale, subject, body_text) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'rejection', 'es', 'Asunto T1', 'Cuerpo T1');

-- Invitación de A1 para F1 (R29: única vía de alta en un tenant existente)
insert into public.tenant_invitations (tenant_id, email, role, token_hash, invited_by) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'free@solo.test', 'recruiter',
   encode(sha256(convert_to('token-invitacion-f1', 'UTF8')), 'hex'), '11111111-1111-4111-8111-111111111111');

-- ── B1 (owner T2) intenta acceder a T1 ───────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.candidates), 1, 'B1 solo ve candidatos de su tenant');
select is((select count(*)::int from public.candidates where id = 'c1000000-0000-4000-8000-000000000001'), 0, 'B1 no ve el candidato de T1');
select is((select count(*)::int from public.candidate_analyses where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'B1 no ve análisis de T1');
select is((select count(*)::int from public.v_candidate_list where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'la vista v_candidate_list respeta RLS');
select is((select count(*)::int from public.email_templates where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'B1 no ve plantillas de T1');
select ok((select count(*) from public.email_templates where tenant_id is null) >= 3, 'B1 ve las plantillas del sistema');
select is((select count(*)::int from public.tenants), 1, 'B1 solo ve su tenant');
select is((select count(*)::int from public.ai_requests where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 0, 'B1 no ve logs de IA de T1');
select throws_ok(
  $$insert into public.candidates (tenant_id, full_name, uploaded_by)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Intruso', '44444444-4444-4444-8444-444444444444')$$,
  '42501', null, 'B1 no puede insertar candidatos en T1');

update public.candidates set full_name = 'hackeado' where id = 'c1000000-0000-4000-8000-000000000001';
reset role;
select is((select full_name from public.candidates where id = 'c1000000-0000-4000-8000-000000000001'),
          'Candidata T1', 'B1 no pudo modificar el candidato de T1');

-- ── A2 (recruiter T1): pool compartido, chats ajenos invisibles, sin escritura IA
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.ai_conversations), 0, 'A2 no ve la conversación privada de A1');
select is((select count(*)::int from public.ai_messages), 0, 'A2 no ve los mensajes de A1');
select is((select count(*)::int from public.candidates where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 1, 'A2 ve el pool compartido de T1');
select is((select count(*)::int from public.ai_requests), 0, 'recruiter no ve logs de IA');
select throws_ok(
  $$insert into public.candidate_analyses (tenant_id, candidate_id, prompt_template_id, inferred_role, score, summary, fit_tier, threshold_snapshot)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1000000-0000-4000-8000-000000000001', gen_random_uuid(), 'x', 1, 'x', 'low', 70)$$,
  '42501', null, 'authenticated no puede escribir análisis (ADR-05)');
select throws_ok(
  $$insert into public.ai_messages (tenant_id, conversation_id, role, content)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'd1000000-0000-4000-8000-000000000001', 'user', 'x')$$,
  '42501', null, 'authenticated no puede escribir mensajes IA');
select throws_ok(
  $$insert into public.usage_counters (tenant_id, metric, period_start, used)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'twin_messages', '1970-01-01', 0)$$,
  '42501', null, 'authenticated no puede tocar cuotas');
select throws_ok(
  $$insert into public.candidate_stage_events (tenant_id, candidate_id, to_stage)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'c1000000-0000-4000-8000-000000000001', 'hired')$$,
  '42501', null, 'authenticated no puede falsificar historial de etapas (R1)');
select lives_ok(
  $$insert into public.candidates (tenant_id, full_name, uploaded_by)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Nuevo de A2', '22222222-2222-4222-8222-222222222222')$$,
  'recruiter crea candidatos en su tenant');
select throws_ok(
  $$update public.candidates set tenant_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    where id = 'c1000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'no se puede mover un candidato de tenant (GRANT por columna)');
select throws_ok(
  $$update public.candidates set expires_at = null where id = 'c1000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'no se puede alterar la retención desde el cliente');
select throws_ok(
  $$insert into public.candidates (tenant_id, full_name, uploaded_by, expires_at)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Retención eterna', '22222222-2222-4222-8222-222222222222', '2999-01-01')$$,
  '42501', null, 'R27: el cliente no puede fijar expires_at al insertar');
select throws_ok(
  $$insert into public.candidates (tenant_id, full_name, uploaded_by, created_at)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Fecha futura', '22222222-2222-4222-8222-222222222222', '2999-01-01')$$,
  '42501', null, 'R27: el cliente no puede fijar created_at al insertar');
reset role;

-- ── A3 (viewer T1): lectura sí, escritura no ─────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.candidates where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 2, 'viewer lee el pool de T1');
select throws_ok(
  $$insert into public.candidates (tenant_id, full_name, uploaded_by)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Viewer', '33333333-3333-4333-8333-333333333333')$$,
  '42501', null, 'viewer no puede crear candidatos');
reset role;

-- ── A1 (owner T1) ────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.ai_conversations), 1, 'el dueño ve su conversación');
select is((select count(*)::int from public.ai_requests where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 1, 'owner ve los logs de IA de su tenant');
select lives_ok(
  $$update public.tenant_settings set min_score_threshold = 80 where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$,
  'owner actualiza settings');
select lives_ok(
  $$select public.create_organization_tenant('Tenant Tres', 'tenant-tres', 'Data Science & AI')$$,
  'RPC create_organization_tenant crea organización');
select throws_ok(
  $$select public.create_organization_tenant('Reservado', 'api')$$,
  '23514', null, 'RPC rechaza subdominio reservado');
select throws_ok(
  $$insert into public.tenant_memberships (tenant_id, user_id, role, status, joined_at)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '55555555-5555-4555-8555-555555555555', 'viewer', 'active', now())$$,
  '42501', null, 'R29: un owner no puede dar de alta miembros sin invitación');

insert into public.email_templates (tenant_id, template_key, locale, subject, body_text, updated_by) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'interview_invitation', 'es', 'Asunto', 'Cuerpo', '44444444-4444-4444-8444-444444444444');
select is(
  (select updated_by from public.email_templates
    where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and template_key = 'interview_invitation'),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'R30: updated_by lo fija el servidor, no el cliente');
reset role;

-- ── F1 acepta la invitación de T1 (R29) ──────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"55555555-5555-4555-8555-555555555555","role":"authenticated"}', true);
set local role authenticated;

select lives_ok(
  $$select public.accept_invitation('token-invitacion-f1')$$,
  'R29: accept_invitation sigue creando la membership');
select is(
  (select role::text from public.tenant_memberships
    where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and user_id = '55555555-5555-4555-8555-555555555555'),
  'recruiter', 'F1 entra a T1 con el rol de la invitación');
reset role;

-- ── anon ─────────────────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;

select throws_ok($$select count(*) from public.candidates$$, '42501', null, 'anon no accede a candidatos');
select ok((select count(*) from public.plans) >= 2, 'anon lee planes públicos');
select is((select company_name from public.get_tenant_branding('tenant-uno')), 'Tenant Uno', 'anon obtiene branding público por subdominio');
select is((select count(*)::int from public.get_tenant_branding('u-555555555555')), 0, 'tenants personales no exponen branding');
reset role;

-- ── Revocación inmediata ─────────────────────────────────────────────────────
update public.tenant_memberships set status = 'suspended'
 where tenant_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and user_id = '22222222-2222-4222-8222-222222222222';

select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.candidates), 0, 'membresía suspendida corta el acceso al instante');
reset role;

select * from finish();
rollback;
