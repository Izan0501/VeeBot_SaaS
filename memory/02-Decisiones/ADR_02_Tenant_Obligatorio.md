---
tipo: adr
dominio: tenancy
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, multitenant]
---

# ADR-02 · Todo usuario pertenece a un tenant

## Contexto
- `/auth/register` crea usuarios sin tenant.
- Los candidatos se aíslan por `user_id` ([[H01_Aislamiento_por_user_id]]).

## Decisión
- **Signup** → tenant `personal`, creado por el trigger `handle_new_user` ([[Auth_Hook_y_RPCs]]).
- **Onboarding** → tenant `organization`, creado por la RPC `create_organization_tenant`.
- `tenant_id NOT NULL` en todas las tablas de negocio ([[Convenciones]]).

## 🔁 Refinamientos de implementación
- **R3.** Los tenants personales reciben un subdominio automático `u-<12 hex>`. El frontend solo redirige a subdominios de tipo `organization`.
- **R4.** Un usuario puede ser owner de hasta 5 tenants `organization`.

## Consecuencias
- RLS uniforme por tenant ([[RLS_Matriz]]).
- Namespace de Pinecone por tenant ([[Contrato_Pinecone]]).
- Cuotas por tenant ([[Tabla_Usage_Counters]]).

## Relacionado
[[Tabla_Tenants]] · [[Tabla_Tenant_Memberships]] · [[Mongo_users]]
