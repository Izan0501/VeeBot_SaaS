---
tipo: hallazgo
dominio: seguridad
severidad: critica
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, auth]
---

# H03 · Escalada de privilegios y reset de contraseña sin autenticación

## Evidencia
- `PUT /auth/me` escribe `role` desde el body (`auth.py:159-176`, línea 171). Settings lo envía (`Settings.jsx:99-106`).
- `POST /auth/reset-password-direct` cambia la contraseña de cualquier email sin token (`auth.py:197-208`).
- `POST /auth/verify-email` permite enumerar usuarios (`auth.py:190-195`).
- `SECRET_KEY` tiene un valor por defecto (`security.py:18`).

## Impacto
- Cualquiera puede tomar el control de cualquier cuenta.
- Cualquier usuario puede convertirse en Premium o Admin sin pagar.

## Resolución en el modelo
- [[ADR_01_Supabase_Auth]]: se eliminan los endpoints.
- [[ADR_03_Plan_vs_Rol]]: el rol solo lo cambian owner o admin, con RLS.
- GRANT por columna en [[Tabla_Profiles]].

## Rama sugerida
`fix/secure-password-reset` y `fix/profile-role-escalation` ([[Ramas_Git]]).
