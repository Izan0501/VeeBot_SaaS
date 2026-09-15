---
tipo: adr
dominio: seguridad
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, auth, supabase]
---

# ADR-01 · Supabase Auth nativo

## Contexto
- JWT propio con `python-jose` HS256; `SECRET_KEY` tiene un valor por defecto inseguro (`server/security.py:18`).
- `/auth/reset-password-direct` cambia contraseñas sin autenticar ([[H03_Escalada_Privilegios_y_Reset]]).
- Las contraseñas se guardan como hashes bcrypt en `users.password` ([[Mongo_users]]).

## Decisión
- Identidad en `auth.users`, con [[Tabla_Profiles]] 1:1 (`profiles.id = auth.users.id`).
- Migración de usuarios con `auth.admin.createUser({ id, email, password_hash, email_confirm: true })`. Supabase acepta hashes bcrypt y Argon2, así que nadie tiene que resetear su contraseña ([[ETL_Runbook]]).
- FastAPI valida el JWT contra el JWKS del proyecto ([[ADR_11_Claves_y_JWT]]).
- El frontend usa supabase-js (rama `feature/supabase-auth-integration`, ver [[Ramas_Git]]).

## Consecuencias
- Se eliminan `/auth/reset-password-direct` y `/auth/verify-email` (este último permite enumerar usuarios).
- RLS se basa en `auth.uid()` ([[RLS_Patrones]]).
- El email vive solo en `auth.users`; `profiles` no lo duplica (3NF).
- El handoff del token por URL entre subdominios se reemplaza en la rama de auth.

## Relacionado
[[Auth_Hook_y_RPCs]] · [[ADR_02_Tenant_Obligatorio]] · [[Backend_Endpoints]]
