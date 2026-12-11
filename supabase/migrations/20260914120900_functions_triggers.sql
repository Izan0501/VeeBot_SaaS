-- =============================================================================
-- 20260914120900_functions_triggers.sql
-- Helpers RLS, cuota atómica, triggers de integridad/auditoría/colas y RPCs.
-- Notas: memory/06-Seguridad/RLS_Patrones.md · memory/07-IA-y-Vectores/Cuota_Atomica.md
--        memory/06-Seguridad/Auth_Hook_y_RPCs.md · memory/05-Modelo-Datos/Relaciones_y_Cascadas.md
-- Convención: security definer + search_path = '' + nombres totalmente calificados.
-- =============================================================================

-- ═════════════════════════════════════════════════════════════════════════════
-- 1. Helpers RLS
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function private.user_tenant_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.tenant_id
  from public.tenant_memberships m
  join public.tenants t on t.id = m.tenant_id
  where m.user_id = (select auth.uid())
    and m.status = 'active'
    and t.status = 'active';
$$;

create or replace function private.user_tenant_ids_with_role(p_roles public.tenant_role[])
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.tenant_id
  from public.tenant_memberships m
  join public.tenants t on t.id = m.tenant_id
  where m.user_id = (select auth.uid())
    and m.status = 'active'
    and t.status = 'active'
    and m.role = any (p_roles);
$$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 2. Plan vigente y cuota atómica
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function private.tenant_plan_id(p_tenant_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.plan_id
       from public.subscriptions s
      where s.tenant_id = p_tenant_id
        and s.status in ('on_trial', 'active', 'past_due', 'paused')
      order by s.created_at desc
      limit 1),
    'starter'
  );
$$;

create or replace function private.consume_quota(
  p_tenant_id uuid,
  p_metric    public.quota_metric,
  p_amount    integer default 1
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_plan     text := private.tenant_plan_id(p_tenant_id);
  v_limit    integer;
  v_interval public.reset_interval;
  v_enabled  boolean;
  v_period   date;
  v_ok       boolean;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'consume_quota: p_amount debe ser positivo' using errcode = '22023';
  end if;

  select e.limit_value, e.reset_interval, e.feature_enabled
    into v_limit, v_interval, v_enabled
  from public.plan_entitlements e
  where e.plan_id = v_plan
    and e.metric = p_metric;

  -- R9: sin entitlement definido o feature deshabilitada → falla cerrado
  if not found or not v_enabled then
    return false;
  end if;

  if v_limit is not null and p_amount > v_limit then
    return false;
  end if;

  v_period := case v_interval
                when 'monthly' then date_trunc('month', now())::date
                else date '1970-01-01'
              end;

  insert into public.usage_counters as uc (tenant_id, metric, period_start, used)
  values (p_tenant_id, p_metric, v_period, p_amount)
  on conflict (tenant_id, metric, period_start)
  do update set used = uc.used + excluded.used,
                updated_at = now()
  where v_limit is null or uc.used + excluded.used <= v_limit
  returning true into v_ok;

  return coalesce(v_ok, false);
end;
$$;

-- R2: wrapper expuesto solo a service_role (backend vía PostgREST)
create or replace function public.consume_quota(
  p_tenant_id uuid,
  p_metric    public.quota_metric,
  p_amount    integer default 1
)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  select private.consume_quota(p_tenant_id, p_metric, p_amount);
$$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 3. Tenancy: subdominios, último owner
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function private.validate_tenant_subdomain()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.subdomain := lower(trim(new.subdomain::text));
  if exists (
    select 1
    from platform.reserved_subdomains r
    where r.subdomain operator(extensions.=) new.subdomain
  ) then
    raise exception 'El subdominio "%" está reservado', new.subdomain using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger validate_tenant_subdomain
  before insert or update of subdomain on public.tenants
  for each row execute function private.validate_tenant_subdomain();

-- R5: no se puede quitar al último owner activo (salvo borrado del tenant en cascada)
create or replace function private.guard_last_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_losing_owner boolean;
begin
  if old.role <> 'owner' or old.status <> 'active' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    v_losing_owner := true;
  else
    v_losing_owner := (new.role <> 'owner' or new.status <> 'active');
  end if;

  if v_losing_owner
     and exists (select 1 from public.tenants t where t.id = old.tenant_id)
     and not exists (
       select 1
       from public.tenant_memberships m
       where m.tenant_id = old.tenant_id
         and m.user_id <> old.user_id
         and m.role = 'owner'
         and m.status = 'active'
     )
  then
    raise exception 'No se puede quitar al último owner activo del tenant %', old.tenant_id
      using errcode = '23514';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger guard_last_owner
  before update or delete on public.tenant_memberships
  for each row execute function private.guard_last_owner();

-- ═════════════════════════════════════════════════════════════════════════════
-- 4. Signup (auth.users) y RPCs de tenancy
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function private.generate_personal_subdomain(p_user_id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select 'u-' || substr(replace(p_user_id::text, '-', ''), 1, 12);
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_intent      text := coalesce(new.raw_user_meta_data ->> 'signup_intent', 'personal');
  v_full_name   text := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
                                      split_part(coalesce(new.email, ''), '@', 1),
                                      ''), 200);
  v_tenant_name text;
  v_tenant_id   uuid;
begin
  insert into public.profiles (id, full_name)
  values (new.id, v_full_name)
  on conflict (id) do nothing;

  -- R3: todo signup que no sea organización ni invitación obtiene un tenant personal
  if v_intent not in ('organization', 'invited') then
    v_tenant_name := case when char_length(v_full_name) >= 2 then left(v_full_name, 100) else 'Mi espacio' end;

    insert into public.tenants (name, subdomain, kind, created_by)
    values (v_tenant_name, private.generate_personal_subdomain(new.id), 'personal', new.id)
    returning id into v_tenant_id;

    insert into public.tenant_branding (tenant_id) values (v_tenant_id);
    insert into public.tenant_settings (tenant_id) values (v_tenant_id);
    insert into public.tenant_memberships (tenant_id, user_id, role, status, joined_at)
    values (v_tenant_id, new.id, 'owner', 'active', now());

    update public.profiles set last_active_tenant_id = v_tenant_id where id = new.id;
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function public.create_organization_tenant(
  p_name            text,
  p_subdomain       text,
  p_ai_niche        text default null,
  p_primary_color   text default null,
  p_accent_color    text default null,
  p_secondary_color text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id   uuid := (select auth.uid());
  v_tenant_id uuid;
  v_owned     integer;
begin
  if v_user_id is null then
    raise exception 'Autenticación requerida' using errcode = '42501';
  end if;

  -- R4: máximo 5 organizaciones como owner
  select count(*) into v_owned
  from public.tenant_memberships m
  join public.tenants t on t.id = m.tenant_id
  where m.user_id = v_user_id
    and m.role = 'owner'
    and t.kind = 'organization';

  if v_owned >= 5 then
    raise exception 'Límite de 5 organizaciones por owner alcanzado' using errcode = '54000';
  end if;

  insert into public.tenants (name, subdomain, kind, created_by)
  values (trim(p_name), lower(trim(p_subdomain)), 'organization', v_user_id)
  returning id into v_tenant_id;

  insert into public.tenant_branding (tenant_id, primary_color, accent_color, secondary_color)
  values (v_tenant_id,
          coalesce(p_primary_color, '#6366F1'),
          coalesce(p_accent_color, '#A855F7'),
          coalesce(p_secondary_color, '#3B82F6'));

  insert into public.tenant_settings (tenant_id, ai_niche)
  values (v_tenant_id, coalesce(nullif(trim(p_ai_niche), ''), 'General / Múltiples Industrias'));

  insert into public.tenant_memberships (tenant_id, user_id, role, status, joined_at)
  values (v_tenant_id, v_user_id, 'owner', 'active', now());

  update public.profiles set last_active_tenant_id = v_tenant_id where id = v_user_id;

  return v_tenant_id;
end;
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_email   text;
  v_inv     public.tenant_invitations%rowtype;
begin
  if v_user_id is null then
    raise exception 'Autenticación requerida' using errcode = '42501';
  end if;

  select u.email into v_email from auth.users u where u.id = v_user_id;

  select i.* into v_inv
  from public.tenant_invitations i
  where i.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
    and i.accepted_at is null
    and i.expires_at > now()
  for update;

  if not found or lower(v_inv.email::text) <> lower(coalesce(v_email, '')) then
    raise exception 'Invitación inválida o expirada' using errcode = '22023';
  end if;

  insert into public.tenant_memberships (tenant_id, user_id, role, status, invited_by, joined_at)
  values (v_inv.tenant_id, v_user_id, v_inv.role, 'active', v_inv.invited_by, now())
  on conflict (tenant_id, user_id) do update
    set role = excluded.role,
        status = 'active',
        joined_at = coalesce(public.tenant_memberships.joined_at, now())
    where public.tenant_memberships.status <> 'active';

  update public.tenant_invitations set accepted_at = now() where id = v_inv.id;
  update public.profiles set last_active_tenant_id = v_inv.tenant_id where id = v_user_id;

  return v_inv.tenant_id;
end;
$$;

create or replace function public.get_tenant_branding(p_subdomain text)
returns table (
  company_name    text,
  primary_color   text,
  accent_color    text,
  secondary_color text,
  theme_mode      text,
  logo_path       text
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.name, b.primary_color, b.accent_color, b.secondary_color, b.theme_mode, b.logo_path
  from public.tenants t
  join public.tenant_branding b on b.tenant_id = t.id
  where t.subdomain operator(extensions.=) (lower(trim(p_subdomain))::extensions.citext)
    and t.status = 'active'
    and t.kind = 'organization';
$$;

-- ═════════════════════════════════════════════════════════════════════════════
-- 5. Candidatos: retención, pipeline, colas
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
  if new.expires_at is not null then
    return new;
  end if;

  -- R11: settings del tenant > retención del plan vigente; null = sin expiración
  select coalesce(ts.data_retention_days, p.data_retention_days)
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

create trigger candidate_set_expires_at
  before insert on public.candidates
  for each row execute function private.candidate_set_expires_at();

create or replace function private.candidate_touch_stage()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.pipeline_stage is distinct from old.pipeline_stage then
    new.stage_changed_at := now();
  end if;
  return new;
end;
$$;

create trigger candidate_touch_stage
  before update of pipeline_stage on public.candidates
  for each row execute function private.candidate_touch_stage();

-- R1: el historial de etapas solo lo escribe este trigger
create or replace function private.log_candidate_stage_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason   text := nullif(current_setting('app.stage_reason', true), '');
  v_email_id uuid := nullif(current_setting('app.stage_email_message_id', true), '')::uuid;
begin
  if tg_op = 'INSERT' then
    insert into public.candidate_stage_events
      (tenant_id, candidate_id, from_stage, to_stage, reason, email_message_id, actor_user_id)
    values
      (new.tenant_id, new.id, null, new.pipeline_stage, coalesce(v_reason, 'created'), v_email_id,
       (select u.id from auth.users u where u.id = (select auth.uid())));
  elsif new.pipeline_stage is distinct from old.pipeline_stage then
    insert into public.candidate_stage_events
      (tenant_id, candidate_id, from_stage, to_stage, reason, email_message_id, actor_user_id)
    values
      (new.tenant_id, new.id, old.pipeline_stage, new.pipeline_stage, coalesce(v_reason, 'manual'), v_email_id,
       (select u.id from auth.users u where u.id = (select auth.uid())));
  end if;
  return null;
end;
$$;

create trigger log_candidate_stage_change
  after insert or update of pipeline_stage on public.candidates
  for each row execute function private.log_candidate_stage_change();

-- R12: no se encola si el tenant se está borrando (lo cubre delete_namespace)
create or replace function private.enqueue_candidate_vector_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.tenants t where t.id = old.tenant_id) then
    perform pgmq.send(
      'vector_sync',
      jsonb_build_object(
        'op', 'delete_prefix',
        'tenant_id', old.tenant_id,
        'candidate_id', old.id,
        'prefix', 'cand#' || old.id::text || '#'
      )
    );
  end if;
  return null;
end;
$$;

create trigger enqueue_candidate_vector_delete
  after delete on public.candidates
  for each row execute function private.enqueue_candidate_vector_delete();

create or replace function private.enqueue_document_storage_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pgmq.send(
    'storage_cleanup',
    jsonb_build_object('tenant_id', old.tenant_id, 'bucket', old.storage_bucket, 'path', old.storage_path)
  );
  return null;
end;
$$;

create trigger enqueue_document_storage_cleanup
  after delete on public.candidate_documents
  for each row execute function private.enqueue_document_storage_cleanup();

create or replace function private.enqueue_tenant_namespace_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pgmq.send(
    'vector_sync',
    jsonb_build_object('op', 'delete_namespace', 'tenant_id', old.id, 'namespace', old.id::text)
  );
  return null;
end;
$$;

create trigger enqueue_tenant_namespace_delete
  after delete on public.tenants
  for each row execute function private.enqueue_tenant_namespace_delete();

-- ═════════════════════════════════════════════════════════════════════════════
-- 6. IA: análisis vigente y última actividad de conversación
-- ═════════════════════════════════════════════════════════════════════════════
-- R21: un solo análisis is_current por candidato
create or replace function private.demote_previous_analysis()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_current then
    update public.candidate_analyses
       set is_current = false
     where tenant_id = new.tenant_id
       and candidate_id = new.candidate_id
       and is_current;
  end if;
  return new;
end;
$$;

create trigger demote_previous_analysis
  before insert on public.candidate_analyses
  for each row execute function private.demote_previous_analysis();

create or replace function private.touch_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ai_conversations
     set last_message_at = new.created_at
   where tenant_id = new.tenant_id
     and id = new.conversation_id
     and (last_message_at is null or last_message_at < new.created_at);
  return null;
end;
$$;

create trigger touch_conversation
  after insert on public.ai_messages
  for each row execute function private.touch_conversation();

-- ═════════════════════════════════════════════════════════════════════════════
-- 7. Email: la plantilla debe ser del sistema o del mismo tenant (R25)
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function private.check_email_template_tenant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.template_id is not null and not exists (
    select 1
    from public.email_templates et
    where et.id = new.template_id
      and (et.tenant_id is null or et.tenant_id = new.tenant_id)
  ) then
    raise exception 'La plantilla % no pertenece al tenant %', new.template_id, new.tenant_id
      using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger check_email_template_tenant
  before insert or update of template_id on public.email_messages
  for each row execute function private.check_email_template_tenant();

-- ═════════════════════════════════════════════════════════════════════════════
-- 8. Auditoría genérica (sin PII de candidatos)
-- ═════════════════════════════════════════════════════════════════════════════
create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row       jsonb;
  v_old       jsonb;
  v_new       jsonb;
  v_tenant_id uuid;
begin
  if tg_op = 'DELETE' then
    v_row := to_jsonb(old);
  else
    v_row := to_jsonb(new);
  end if;

  v_tenant_id := (v_row ->> 'tenant_id')::uuid;

  -- Omitir si el tenant ya no existe (borrado en cascada)
  if v_tenant_id is null or not exists (select 1 from public.tenants t where t.id = v_tenant_id) then
    return null;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new); end if;

  if tg_table_name = 'candidates' then
    v_old := v_old - array['full_name', 'email', 'phone'];
    v_new := v_new - array['full_name', 'email', 'phone'];
  end if;

  insert into public.audit_logs (tenant_id, actor_user_id, action, entity_type, entity_id, changes)
  values (
    v_tenant_id,
    (select u.id from auth.users u where u.id = (select auth.uid())),
    tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'user_id', v_row ->> 'tenant_id')::uuid,
    jsonb_strip_nulls(jsonb_build_object('old', v_old, 'new', v_new))
  );
  return null;
end;
$$;

create trigger audit_tenant_memberships
  after insert or update or delete on public.tenant_memberships
  for each row execute function private.audit_row();

create trigger audit_tenant_settings
  after update on public.tenant_settings
  for each row execute function private.audit_row();

create trigger audit_subscriptions
  after insert or update or delete on public.subscriptions
  for each row execute function private.audit_row();

create trigger audit_candidates_delete
  after delete on public.candidates
  for each row execute function private.audit_row();

-- ═════════════════════════════════════════════════════════════════════════════
-- 9. updated_at automático
-- ═════════════════════════════════════════════════════════════════════════════
create trigger set_updated_at before update on public.tenants         for each row execute function extensions.moddatetime(updated_at);
create trigger set_updated_at before update on public.tenant_branding for each row execute function extensions.moddatetime(updated_at);
create trigger set_updated_at before update on public.tenant_settings for each row execute function extensions.moddatetime(updated_at);
create trigger set_updated_at before update on public.profiles        for each row execute function extensions.moddatetime(updated_at);
create trigger set_updated_at before update on public.subscriptions   for each row execute function extensions.moddatetime(updated_at);
create trigger set_updated_at before update on public.usage_counters  for each row execute function extensions.moddatetime(updated_at);
create trigger set_updated_at before update on public.candidates      for each row execute function extensions.moddatetime(updated_at);
create trigger set_updated_at before update on public.interviews      for each row execute function extensions.moddatetime(updated_at);
create trigger set_updated_at before update on public.email_templates for each row execute function extensions.moddatetime(updated_at);

-- ═════════════════════════════════════════════════════════════════════════════
-- 10. Privilegios de ejecución (mínimo privilegio)
-- ═════════════════════════════════════════════════════════════════════════════
revoke execute on all functions in schema private from public, anon, authenticated;

grant execute on function private.user_tenant_ids()                                        to authenticated, service_role;
grant execute on function private.user_tenant_ids_with_role(public.tenant_role[])          to authenticated, service_role;
grant execute on function private.tenant_plan_id(uuid)                                     to service_role;
grant execute on function private.consume_quota(uuid, public.quota_metric, integer)        to service_role;

revoke execute on function public.consume_quota(uuid, public.quota_metric, integer)        from public, anon, authenticated;
grant  execute on function public.consume_quota(uuid, public.quota_metric, integer)        to service_role;

revoke execute on function public.create_organization_tenant(text, text, text, text, text, text) from public, anon;
grant  execute on function public.create_organization_tenant(text, text, text, text, text, text) to authenticated, service_role;

revoke execute on function public.accept_invitation(text) from public, anon;
grant  execute on function public.accept_invitation(text) to authenticated, service_role;

revoke execute on function public.get_tenant_branding(text) from public;
grant  execute on function public.get_tenant_branding(text) to anon, authenticated, service_role;
