-- =============================================================================
-- 20260914121200_storage.sql
-- Buckets y políticas de Storage por carpeta de tenant.
-- Nota: memory/06-Seguridad/Storage_Buckets_y_Politicas.md
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('cvs',           'cvs',           false, 10485760, array['application/pdf']),
  ('tenant-assets', 'tenant-assets', true,  2097152,  array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ── cvs (privado): lectura para miembros; escritura solo backend (secret key / signed upload URL)
create policy cvs_members_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'cvs'
    and (storage.foldername(name))[1] in (select t::text from private.user_tenant_ids() as t)
  );

-- ── tenant-assets (lectura pública por bucket): escritura owner/admin en su carpeta
create policy tenant_assets_admin_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'tenant-assets'
    and (storage.foldername(name))[1] in (
      select t::text from private.user_tenant_ids_with_role('{owner,admin}') as t
    )
  );

create policy tenant_assets_admin_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'tenant-assets'
    and (storage.foldername(name))[1] in (
      select t::text from private.user_tenant_ids_with_role('{owner,admin}') as t
    )
  );

create policy tenant_assets_admin_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'tenant-assets'
    and (storage.foldername(name))[1] in (
      select t::text from private.user_tenant_ids_with_role('{owner,admin}') as t
    )
  )
  with check (
    bucket_id = 'tenant-assets'
    and (storage.foldername(name))[1] in (
      select t::text from private.user_tenant_ids_with_role('{owner,admin}') as t
    )
  );

create policy tenant_assets_admin_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'tenant-assets'
    and (storage.foldername(name))[1] in (
      select t::text from private.user_tenant_ids_with_role('{owner,admin}') as t
    )
  );
