---
tipo: seguridad
dominio: seguridad
estado: aprobado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-15
tags: [veebot, backend, service-role, seguridad]
---

# 🧱 Acceso del backend: usuario y sistema

> 🔁 **Refinamiento (ADR-13):** en lugar de dos clientes de PostgREST, FastAPI usa transacciones de Postgres con RLS ([[ADR_13_Acceso_Datos_Backend]]).

## Dos tipos de transacción
| Transacción | Rol en Postgres | RLS | Para qué |
|---|---|---|---|
| `user_tx(auth)` | `authenticated` + `request.jwt.claims` del JWT verificado | ✅ Aplica | Lecturas y CRUD que inicia el usuario (candidatos, plantillas, entrevistas, borrar memoria) y toda verificación de acceso |
| `system_tx(auth?)` | Rol de conexión (`postgres`, `bypassrls`), con los claims del usuario si existe | ❌ No aplica | Artefactos de IA, colas `pgmq`, cuotas, webhooks, purgas y altas atómicas |

## Clientes HTTP (secret key en el header `apikey`)
| Servicio | Uso |
|---|---|
| Auth (GoTrue) | Proxy de login y signup ([[ADR_14_Auth_Proxy_Transitorio]]); admin API para crear, actualizar y borrar usuarios |
| Storage | Subir y borrar CVs en `cvs`; URLs firmadas |

## Regla de oro con `system_tx`
1. **Primero** verificar el acceso con `user_tx`. Ejemplo: `select id from candidates where id = :id` devuelve una fila solo si el usuario pertenece al tenant.
2. Tomar `tenant_id` **de la fila verificada**, nunca del body del request.
3. Escribir con `system_tx`.
4. Última barrera: las FKs compuestas `(tenant_id, x_id)` hacen fallar cualquier escritura que mezcle tenants ([[ADR_06_FKs_Compuestas]]).

## Verificación del JWT
- PyJWT con el JWKS del proyecto (`/auth/v1/.well-known/jwks.json`), en caché como máximo 10 minutos.
- Comprueba la firma (ES256 o RS256, según el `kid`), `aud = authenticated`, `iss`, `exp` y `role = authenticated`. Sin secretos compartidos ([[ADR_11_Claves_y_JWT]]).
- El tenant activo sale del header `X-Tenant-Id` o del claim `active_tenant_id`, y siempre se valida contra una membresía activa con `user_tx`. Los claims por sí solos no autorizan nada ([[Auth_Hook_y_RPCs]]).

Resuelve [[H02_IDOR_Endpoints]] · [[H04_Score_Falsificable]] · Rama `refactor/backend-supabase-data-layer` ([[Ramas_Git]])
