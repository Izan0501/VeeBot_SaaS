---
tipo: hallazgo
dominio: billing
severidad: media
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, rbac]
---

# H17 · Listas de "roles premium" inconsistentes

## Evidencia
| Lugar | Roles con acceso premium |
|---|---|
| `client/src/App.jsx:52` | Premium, Agency, Agency Pro |
| `client/src/context/AuthContext.jsx:26` | Premium, Admin, Reclutador, Agency, tenant_admin |
| `useDashboard.jsx:12`, `DigitalTwin.jsx:16`, `Settings.jsx:52` | Premium, Admin, Reclutador, Agency, Agency Pro |
| `client/src/components/common/Sidebar.jsx:32` | Premium, Admin, Reclutador |
| `server/routes/candidates.py:295,357,468,581` | Premium, Admin, Reclutador, Agency, Agency Pro |
| `server/routes/features.py:166`, `communications.py:229` | Premium, Admin, Reclutador |
| `server/routes/auth.py:128-131` (branding) | tenant_admin, Agency Pro, Agency, Admin, admin, Premium, Reclutador |

## Impacto
Un `tenant_admin` no puede usar Versus ni enviar emails, y Agency ve la UI desbloqueada pero el backend le devuelve 403.

## Resolución en el modelo
[[ADR_03_Plan_vs_Rol]]: permisos por [[Tabla_Plan_Entitlements]] y rol por [[Tabla_Tenant_Memberships]].
