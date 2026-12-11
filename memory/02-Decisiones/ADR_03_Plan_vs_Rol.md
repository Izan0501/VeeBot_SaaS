---
tipo: adr
dominio: billing
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, rbac, planes]
---

# ADR-03 · Plan separado del rol

## Contexto
- `users.role` mezcla plan (Free, Premium, Agency, Agency Pro) y permisos (tenant_admin, Admin, Reclutador).
- El propio usuario puede editar su rol ([[H03_Escalada_Privilegios_y_Reset]]).
- Hay 6 listas distintas de "roles premium" en el código ([[H17_Roles_Premium_Inconsistentes]]).

## Decisión
- **Plan:** la [[Tabla_Subscriptions]] del tenant, con límites en [[Tabla_Plan_Entitlements]].
- **Rol:** [[Tabla_Tenant_Memberships]] con `owner`, `admin`, `recruiter` o `viewer`.

## Consecuencias
- El acceso a funciones se decide por entitlements, nunca comparando textos de rol ([[Cuota_Atomica]]).
- El mapeo de los roles legacy está en [[Mapeo_Mongo_SQL]].
- Los límites de producto están en [[Planes_y_Limites]].

## Relacionado
[[Lemon_Squeezy]] · [[RLS_Matriz]]
