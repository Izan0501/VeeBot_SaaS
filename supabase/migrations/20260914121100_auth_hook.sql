-- =============================================================================
-- 20260914121100_auth_hook.sql
-- Custom Access Token Hook: claims de conveniencia (NO frontera de seguridad).
-- Sin security definer (recomendación Supabase): grants + políticas explícitas.
-- Config local: supabase/config.toml → [auth.hook.custom_access_token]
-- Nota: memory/06-Seguridad/Auth_Hook_y_RPCs.md
-- =============================================================================

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user_id uuid  := (event ->> 'user_id')::uuid;
  v_claims  jsonb := coalesce(event -> 'claims', '{}'::jsonb);
  v_tenant  uuid;
  v_role    public.tenant_role;
begin
  select p.last_active_tenant_id
    into v_tenant
  from public.profiles p
  where p.id = v_user_id;

  if v_tenant is not null then
    select m.role
      into v_role
    from public.tenant_memberships m
    join public.tenants t on t.id = m.tenant_id
    where m.user_id = v_user_id
      and m.tenant_id = v_tenant
      and m.status = 'active'
      and t.status = 'active';
  end if;

  if v_role is null then
    v_tenant := null;
  end if;

  v_claims := jsonb_set(
    v_claims,
    '{app_metadata}',
    coalesce(v_claims -> 'app_metadata', '{}'::jsonb)
      || jsonb_build_object('active_tenant_id', v_tenant, 'tenant_role', v_role)
  );

  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;

grant select on table public.profiles           to supabase_auth_admin;
grant select on table public.tenant_memberships to supabase_auth_admin;
grant select on table public.tenants            to supabase_auth_admin;

create policy auth_admin_select_profiles on public.profiles
  as permissive for select to supabase_auth_admin
  using ( true );

create policy auth_admin_select_tenant_memberships on public.tenant_memberships
  as permissive for select to supabase_auth_admin
  using ( true );

create policy auth_admin_select_tenants on public.tenants
  as permissive for select to supabase_auth_admin
  using ( true );
