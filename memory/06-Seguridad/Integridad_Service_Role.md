---
tipo: seguridad
dominio: seguridad
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, backend, service-role, seguridad]
---

# 🧱 Uso de service role en el backend

## Dos clientes en FastAPI
| Cliente | Credencial | RLS | Para qué |
|---|---|---|---|
| **Usuario** | publishable key + JWT del request | ✅ Aplica | Lecturas y CRUD que inicia el usuario (candidatos, plantillas, entrevistas, borrar memoria) |
| **Sistema** | secret key (`sb_secret_…`) o `DATABASE_URL` | ❌ No aplica | Artefactos de IA, webhooks, workers de colas, purgas y ETL |

## Regla de oro con el cliente de sistema
1. **Primero** verificar el acceso con el cliente del usuario. Ejemplo: `select id from candidates where id = :id` devuelve una fila solo si el usuario pertenece al tenant.
2. Tomar `tenant_id` **de la fila verificada**, nunca del body del request.
3. Escribir con el cliente de sistema.
4. Última barrera: las FKs compuestas `(tenant_id, x_id)` hacen fallar cualquier escritura que mezcle tenants ([[ADR_06_FKs_Compuestas]]).

## Verificación del JWT
PyJWT con `PyJWKClient(SUPABASE_JWKS_URL)`: comprueba `aud = authenticated`, `exp` e `iss`. Nada de secretos compartidos ([[ADR_11_Claves_y_JWT]]).

Resuelve [[H02_IDOR_Endpoints]] · [[H04_Score_Falsificable]] · Rama `refactor/backend-supabase-data-layer` ([[Ramas_Git]])
