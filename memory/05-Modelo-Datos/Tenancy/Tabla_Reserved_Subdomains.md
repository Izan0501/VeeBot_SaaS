---
tipo: tabla
dominio: tenancy
estado: verificado-local
schema: platform
migracion: 20260914120200_tenancy.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, tabla, platform, subdominios]
---

# Tabla_Reserved_Subdomains — `platform.reserved_subdomains`

| Columna | Tipo | Restricciones |
|---|---|---|
| subdomain | citext | PK |

- **Seed** (migración `20260914121400_reference_data.sql`): www, api, admin, app, veebot, mail, soporte, dashboard, auth, static, cdn.
- **Lo usa** el trigger `validate_tenant_subdomain` de [[Tabla_Tenants]].
- **Acceso:** esquema `platform`, no expuesto; RLS activo sin políticas.
- **Resuelve** [[H13_Subdominios_Reservados]]. El frontend debería leer esta lista en lugar de tener la suya.
