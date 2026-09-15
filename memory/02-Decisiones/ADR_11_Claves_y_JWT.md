---
tipo: adr
dominio: seguridad
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, jwt, claves]
---

# ADR-11 · Claves nuevas y JWT asimétrico

## Decisión
- `sb_publishable_…` en el frontend y `sb_secret_…` **solo** en el backend ([[Variables_Entorno]]).
- JWT con claves de firma asimétricas:
  - FastAPI lo verifica con JWKS (`/auth/v1/.well-known/jwks.json`, por ejemplo con `PyJWKClient` de PyJWT).
  - supabase-js usa `getClaims()`.
- Las claves legacy `anon` y `service_role` dejan de funcionar a fin de 2026: no se usan.

## Consecuencias
- No hay secretos compartidos para validar tokens.
- Los claims personalizados son de conveniencia, no autorizan nada ([[Auth_Hook_y_RPCs]]).

## Relacionado
[[ADR_01_Supabase_Auth]] · [[Integridad_Service_Role]]
