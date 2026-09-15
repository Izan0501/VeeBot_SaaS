---
tipo: seguridad
dominio: seguridad
estado: verificado-local
migracion: 20260914120900_functions_triggers.sql · 20260914121000_rls_policies_grants.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, rls, sql, patrones]
---

# 🧩 Patrones RLS (SQL)

## Helpers (`private`, security definer)
```sql
create or replace function private.user_tenant_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select m.tenant_id
  from public.tenant_memberships m
  join public.tenants t on t.id = m.tenant_id
  where m.user_id = (select auth.uid()) and m.status = 'active' and t.status = 'active';
$$;

create or replace function private.user_tenant_ids_with_role(p_roles public.tenant_role[])
returns setof uuid language sql stable security definer set search_path = '' as $$
  select m.tenant_id
  from public.tenant_memberships m
  join public.tenants t on t.id = m.tenant_id
  where m.user_id = (select auth.uid()) and m.status = 'active' and t.status = 'active'
    and m.role = any (p_roles);
$$;
```

## A · Datos compartidos del tenant (lectura)
```sql
create policy members_select_candidates on public.candidates
for select to authenticated
using ( tenant_id in (select private.user_tenant_ids()) );
```

## B · Escritura por rol (WITH CHECK impide mover filas a otro tenant)
```sql
create policy writers_insert_candidates on public.candidates
for insert to authenticated
with check (
  tenant_id in (select private.user_tenant_ids_with_role('{owner,admin,recruiter}'))
  and uploaded_by = (select auth.uid())
);
```

## C · Chats privados
```sql
create policy owner_select_ai_conversations on public.ai_conversations
for select to authenticated
using ( user_id = (select auth.uid()) and tenant_id in (select private.user_tenant_ids()) );

create policy owner_select_ai_messages on public.ai_messages
for select to authenticated
using ( tenant_id in (select private.user_tenant_ids())
        and conversation_id in (select c.id from public.ai_conversations c
                                where c.user_id = (select auth.uid())) );
```

## D · Plantillas (sistema + tenant)
```sql
create policy members_select_email_templates on public.email_templates
for select to authenticated
using ( tenant_id is null or tenant_id in (select private.user_tenant_ids()) );
```

## Reglas de rendimiento (verificadas en la documentación de Supabase)
- Funciones siempre dentro de `(select …)`, para que se evalúen una vez por consulta (initPlan).
- `to authenticated` en todas las políticas.
- Índices en `tenant_id` y `user_id` ([[Indices]]).
- El cliente filtra además por `tenant_id` activo.
- Las funciones `security definer` nunca van en un esquema expuesto.

Ver [[RLS_Matriz]] · [[RLS_Base_y_Grants]]
