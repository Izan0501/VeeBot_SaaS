---
tipo: estado-actual
dominio: tenancy
estado: legacy
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, mongodb, legacy, auth]
---

# Colección `users` (MongoDB)

**Escriben:**
- `auth.py:19-31` (register)
- `onboarding.py:50-65` (tenant_admin)
- `auth.py:166-175` (PUT `/auth/me`)
- `auth.py:152-155` (branding de usuario solo)
- `payments.py:134-141` (webhook)
- `communications.py:217-220` (plantillas)

| Campo | Tipo | Destino |
|---|---|---|
| `_id` | ObjectId | `auth.users.id` = [[Tabla_Profiles]] `.id` (UUID nuevo) |
| `tenant_id` | str? (no existe en Free) | [[Tabla_Tenant_Memberships]] |
| `email` | str | `auth.users.email` |
| `password` | hash bcrypt | `auth.users.encrypted_password` (importado) |
| `name` | str | `profiles.full_name` |
| `role` | Free, Premium, Agency, Agency Pro, tenant_admin, Admin, admin, Reclutador | plan + rol ([[ADR_03_Plan_vs_Rol]]) |
| `settings.min_score` / `settings.auto_reject` | int / bool | [[Tabla_Tenant_Settings]] |
| `settings.model` | `"llama-3.3-70b-versatile"` (obsoleto) | ❌ se descarta |
| `branding.*` | usuarios solo | [[Tabla_Tenant_Branding]] del tenant personal |
| `email_templates.{rejection,interview}.{subject,body}` | dict | [[Tabla_Plantillas_Email]] del tenant |
| `customer_id` | Lemon Squeezy | [[Tabla_Subscriptions]] `.provider_customer_id` |
| `created_at` / `updated_at` | datetime | `profiles.created_at` |

Hallazgos: [[H03_Escalada_Privilegios_y_Reset]] · [[H17_Roles_Premium_Inconsistentes]]
