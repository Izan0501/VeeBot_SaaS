---
tipo: adr
dominio: seguridad
estado: aprobado
confirmado_por_usuario: 2026-09-15
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-15
tags: [veebot, adr, auth, backend, supabase]
---

# ADR-14 · Proxy temporal de autenticación en FastAPI

## Contexto
- [[ADR_01_Supabase_Auth]] mueve la identidad a Supabase Auth y prevé usar supabase-js en el frontend (`feature/supabase-auth-integration`).
- Hoy el frontend autentica contra FastAPI:
  - `POST /auth/login`: guarda el token en `localStorage` y en una cookie de dominio.
  - `POST /onboarding`: pasa el token por URL al subdominio (`/auth/handoff`).
  - `GET /auth/me`.
- Decisión del usuario (2026-09-15): mantener esos contratos mientras el frontend no migre.

## Decisión
- **`POST /auth/login`:** password grant de GoTrue con la publishable key. Responde `{access_token, token_type, subdomain}` y agrega `refresh_token` y `expires_in`, que el frontend actual ignora.
- **`POST /auth/register`:** signup de GoTrue con `signup_intent = personal`; el trigger crea el tenant personal.
- **`POST /onboarding`:**
  1. Crea el usuario con la admin API (`signup_intent = organization`, email confirmado).
  2. Llama a `create_organization_tenant` en `user_tx`, con los claims del usuario nuevo.
  3. Hace login.
  - Si la RPC falla, borra el usuario creado.
- **`PUT /auth/change-password`:** valida la contraseña actual con un password grant y guarda la nueva con la admin API.
- **Se eliminan** `/auth/verify-email` y `/auth/reset-password-direct`, que pasan a responder 410. Ninguna pantalla los usa ([[H03_Escalada_Privilegios_y_Reset]]).
- `subdomain` solo se devuelve si el tenant activo es una organización, porque los tenants personales no tienen portal.

## Consecuencias
- El frontend sigue funcionando sin cambios de auth. El token pasa a ser un JWT de Supabase de 1 h, sin refresh en el frontend, igual que hoy.
- El proxy se retira cuando llegue `feature/supabase-auth-integration` ([[Ramas_Git]]).
- El backend nunca guarda contraseñas: solo las reenvía a GoTrue en la misma petición y nunca las registra en logs.

## Relacionado
[[ADR_11_Claves_y_JWT]] · [[ADR_13_Acceso_Datos_Backend]] · [[Contrato_API_Compat]] · [[Auth_Hook_y_RPCs]]
