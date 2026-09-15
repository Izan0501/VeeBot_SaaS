-- =============================================================================
-- 20260914121300_queues_cron.sql
-- Colas pgmq (no expuestas) y jobs pg_cron de retención/reconciliación/purga.
-- Notas: memory/09-Operacion/Colas_pgmq.md · memory/09-Operacion/Cron_y_Retencion.md
-- =============================================================================

-- ── Colas ────────────────────────────────────────────────────────────────────
select pgmq.create('vector_sync');
select pgmq.create('ai_scoring');
select pgmq.create('email_outbox');
select pgmq.create('storage_cleanup');

-- ── Purga de tenants en pending_deletion (> 30 días, sin suscripción vigente)
create or replace function private.purge_pending_tenants()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_count  integer := 0;
  v_tenant record;
begin
  for v_tenant in
    select t.id
    from public.tenants t
    where t.status = 'pending_deletion'
      and t.deleted_at < now() - interval '30 days'
      and not exists (
        select 1
        from public.subscriptions s
        where s.tenant_id = t.id
          and s.status in ('on_trial', 'active', 'past_due', 'paused')
      )
  loop
    delete from public.subscriptions where tenant_id = v_tenant.id;  -- RESTRICT: primero las terminadas
    delete from public.tenants where id = v_tenant.id;                -- cascadas + delete_namespace
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke execute on function private.purge_pending_tenants() from public, anon, authenticated;
grant execute on function private.purge_pending_tenants() to service_role;

-- ── Jobs (idempotentes: cron.schedule con nombre reemplaza el job existente) ─
select cron.schedule(
  'retention_expire_candidates',
  '0 3 * * *',
  $$delete from public.candidates where expires_at < now()$$
);

select cron.schedule(
  'invitations_expire',
  '30 3 * * *',
  $$delete from public.tenant_invitations where accepted_at is null and expires_at < now() - interval '7 days'$$
);

select cron.schedule(
  'vector_reconcile',
  '0 4 * * *',
  $$select pgmq.send('vector_sync', jsonb_build_object('op', 'reconcile', 'tenant_id', t.id)) from public.tenants t where t.status = 'active'$$
);

select cron.schedule(
  'ai_requests_retention',
  '0 5 * * 0',
  $$delete from public.ai_requests where created_at < now() - interval '180 days'$$
);

select cron.schedule(
  'tenant_purge',
  '0 6 * * *',
  $$select private.purge_pending_tenants()$$
);
