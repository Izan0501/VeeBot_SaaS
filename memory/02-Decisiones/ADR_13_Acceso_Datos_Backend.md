---
tipo: adr
dominio: backend
estado: aprobado
confirmado_por_usuario: 2026-09-15
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-15
tags: [veebot, adr, backend, postgres, rls, psycopg]
---

# ADR-13 · Acceso a datos del backend: psycopg con RLS por transacción

## Contexto
- [[Integridad_Service_Role]] preveía dos clientes de PostgREST: uno de usuario (publishable key + JWT) y otro de sistema (secret key).
- Los flujos aprobados necesitan varias escrituras atómicas y variables de transacción:
  - [[Flujo_Scoring]]: análisis + skills + cambio de etapa con `set_config('app.stage_reason')`.
  - [[Flujo_Emails]]: `email_messages` + entrevista + etapa + cola.
  - [[Pipeline_Vectorial]]: documento + chunks + `pgmq.send`.
  - [[Cuota_Atomica]]: `private.consume_quota`, que no está expuesta por la API.
- PostgREST no permite transacciones de varias sentencias ni `set_config` fuera de una RPC, y las colas no se exponen ([[Colas_pgmq]]).
- Verificado en local (2026-09-15):
  - `postgres` es miembro de `authenticated` y de `service_role`, y tiene `bypassrls`.
  - `service_role` no tiene USAGE en `pgmq`.
  - GoTrue y Storage aceptan la secret key en el header `apikey` (sin ella, la admin API responde 401).

## Decisión
- FastAPI usa **psycopg 3** con un pool (`psycopg_pool.AsyncConnectionPool`) contra `DATABASE_URL`. En la nube, con el pooler de Supavisor en modo transacción, se configura `prepare_threshold=None`.
- **`user_tx(auth)`:** transacción con `set_config('role', 'authenticated', true)` y `set_config('request.jwt.claims', <claims del JWT verificado>, true)`. La RLS se aplica igual que en PostgREST; es el mismo mecanismo que usan los tests pgTAP.
- **`system_tx(auth=None)`:** transacción con el rol de conexión (`postgres`).
  - Si hay usuario, carga sus claims para que `auth.uid()` complete autoría y auditoría en los triggers.
  - Solo sirve para artefactos de IA, colas, cuotas, webhooks, purgas y altas atómicas.
  - Siempre se usa **después** de verificar el acceso con `user_tx` (regla de oro de [[Integridad_Service_Role]]).
- **Auth admin y Storage:** llamadas HTTP con `httpx` y la secret key en `apikey`. Las claves `sb_secret_` no se aceptan como `Bearer`, así que no se usa `supabase-py`.
- **JWT:** se verifica en el propio backend con PyJWT y el JWKS del proyecto ([[ADR_11_Claves_y_JWT]]).

## Consecuencias
- Todos los flujos tienen transacciones reales, y `app.stage_reason` y `pgmq` quedan disponibles sin exponer nada nuevo por la API.
- El backend valida el JWT antes de fijar los claims: un error ahí equivale a suplantar usuarios. Por eso `core/auth.py` tiene tests de firma, `aud`, `iss`, `exp` y `role`.
- `set_config(..., true)` dura solo la transacción, así que la conexión vuelve limpia al pool.
- Pendiente para la nube: reemplazar `postgres` por un rol de login dedicado (miembro de `authenticated`, con `bypassrls` y USAGE en `pgmq`).

## Relacionado
[[ADR_05_IA_Solo_Backend]] · [[ADR_14_Auth_Proxy_Transitorio]] · [[RLS_Base_y_Grants]] · [[Backend_Endpoints]]
