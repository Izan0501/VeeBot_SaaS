-- =============================================================================
-- 20260914120000_extensions_schemas.sql
-- Extensiones, esquemas y red de seguridad RLS.
-- Notas: memory/02-Decisiones/ADR_10_Esquemas.md
--        memory/06-Seguridad/RLS_Base_y_Grants.md
-- =============================================================================

-- ── Extensiones ──────────────────────────────────────────────────────────────
create extension if not exists citext      with schema extensions;
create extension if not exists pg_trgm     with schema extensions;
create extension if not exists moddatetime with schema extensions;
create extension if not exists pgmq;
create extension if not exists pg_cron     with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- ── Esquemas internos (NO expuestos en la Data API) ──────────────────────────
create schema if not exists private;
create schema if not exists platform;

comment on schema private  is 'Helpers security definer (RLS, cuotas, triggers). No exponer en la API.';
comment on schema platform is 'Datos internos de la plataforma (prompts, vector_indexes, webhooks, contacto). No exponer.';

revoke all on schema private  from public, anon, authenticated;
revoke all on schema platform from public, anon, authenticated;

-- authenticated necesita USAGE para evaluar políticas que llaman a private.*
grant usage on schema private  to authenticated, service_role;
grant usage on schema platform to service_role;

-- ── R23: RLS automática en tablas nuevas de public (defensa en profundidad) ──
create or replace function private.rls_auto_enable()
returns event_trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  cmd record;
begin
  for cmd in
    select *
    from pg_event_trigger_ddl_commands()
    where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      and object_type in ('table', 'partitioned table')
  loop
    if cmd.schema_name = 'public' then
      begin
        execute format('alter table if exists %s enable row level security', cmd.object_identity);
      exception when others then
        raise log 'rls_auto_enable: no se pudo activar RLS en %', cmd.object_identity;
      end;
    end if;
  end loop;
end;
$$;

drop event trigger if exists ensure_rls;
create event trigger ensure_rls
  on ddl_command_end
  when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  execute function private.rls_auto_enable();
