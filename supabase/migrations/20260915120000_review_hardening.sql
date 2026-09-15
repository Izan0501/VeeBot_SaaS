-- =============================================================================
-- 20260915120000_review_hardening.sql
-- Revisión post-suspensión (2026-09-15). Corrige migraciones ya integradas en dev
-- (las migraciones integradas no se editan):
--   R27 · GRANT INSERT por columna en candidates: el cliente no fija expires_at,
--         created_at, stage_changed_at, updated_at ni legacy_mongo_id
--   R28 · el plan vigente es el tope de la retención; el tenant solo puede acortarla
--   R29 · sin INSERT directo en tenant_memberships: altas solo por funciones security definer
--   R30 · updated_by de email_templates lo fija el servidor
-- Notas: memory/11-Git/Bitacora_refactor-db-structure.md · memory/06-Seguridad/RLS_Base_y_Grants.md
--        memory/09-Operacion/Cron_y_Retencion.md · memory/05-Modelo-Datos/Tenancy/Tabla_Tenant_Memberships.md
-- =============================================================================

-- ═════════════════════════════════════════════════════════════════════════════
-- R27: al insertar candidatos, el cliente no fija retención, fechas ni IDs legacy
-- ═════════════════════════════════════════════════════════════════════════════
revoke insert on public.candidates from authenticated;
grant insert (id, tenant_id, full_name, email, phone, source, pipeline_stage, uploaded_by)
  on public.candidates to authenticated;

-- ═════════════════════════════════════════════════════════════════════════════
-- R28: el plan vigente es el tope de la retención
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function private.candidate_set_expires_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_days integer;
begin
  -- Un expires_at explícito solo puede venir del backend o del ETL:
  -- authenticated no tiene GRANT INSERT sobre expires_at ni created_at (R27)
  if new.expires_at is not null then
    return new;
  end if;

  -- R11 + R28: el plan vigente es el tope; el tenant solo puede acortar la retención.
  -- null en ambos = sin expiración
  select case
           when p.data_retention_days is null  then ts.data_retention_days
           when ts.data_retention_days is null then p.data_retention_days
           else least(ts.data_retention_days, p.data_retention_days)
         end
    into v_days
  from public.plans p
  left join public.tenant_settings ts on ts.tenant_id = new.tenant_id
  where p.id = private.tenant_plan_id(new.tenant_id);

  if v_days is not null then
    new.expires_at := new.created_at + make_interval(days => v_days);
  end if;
  return new;
end;
$$;

-- ═════════════════════════════════════════════════════════════════════════════
-- R29: altas de miembros solo por signup, create_organization_tenant y accept_invitation
-- ═════════════════════════════════════════════════════════════════════════════
drop policy admins_insert_tenant_memberships on public.tenant_memberships;
revoke insert on public.tenant_memberships from authenticated;

-- ═════════════════════════════════════════════════════════════════════════════
-- R30: la autoría de una plantilla la fija el servidor, no el cliente
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function private.set_email_template_updated_by()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  -- Sin usuario autenticado (backend, seed, ETL) se conserva el valor recibido
  if v_uid is not null then
    new.updated_by := (select u.id from auth.users u where u.id = v_uid);
  end if;
  return new;
end;
$$;

create trigger set_email_template_updated_by
  before insert or update on public.email_templates
  for each row execute function private.set_email_template_updated_by();

-- Mínimo privilegio, igual que el resto de funciones de private
revoke execute on function private.set_email_template_updated_by() from public, anon, authenticated;
