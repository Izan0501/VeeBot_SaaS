---
tipo: hallazgo
dominio: tenancy
severidad: baja
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, subdominios]
---

# H13 · Tres listas distintas de subdominios reservados

## Evidencia
| Lugar | Lista |
|---|---|
| `server/schemas.py:66` | www, api, admin, app, veebot, mail, soporte |
| `client/src/pages/Onboarding.jsx:41` | api, admin, mail, www, app, dashboard, veebot |
| `client/src/context/TenantContext.jsx:13` | www, app, admin, api, mail, veebot |

## Resolución en el modelo
[[Tabla_Reserved_Subdomains]], validada por trigger en [[Tabla_Tenants]]. La lista unificada es la unión de las tres, más `auth`, `static` y `cdn`.
