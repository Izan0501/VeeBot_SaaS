---
tipo: seguridad
dominio: seguridad
estado: verificado-local
migracion: 20260914121000_rls_policies_grants.sql · 20260915120000_review_hardening.sql
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, rls, matriz]
---

# 🧮 Matriz RLS

> **Miembros** = membresía `active` en un tenant `active` (`private.user_tenant_ids()`). **Escritores** = owner, admin y recruiter.

| Tabla | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| [[Tabla_Tenants]] | miembros | RPC | owner/admin (`name`) | backend/cron |
| [[Tabla_Tenant_Branding]] | miembros | RPC/trigger | owner/admin | cascada |
| [[Tabla_Tenant_Settings]] | miembros | RPC/trigger | owner/admin | cascada |
| [[Tabla_Profiles]] | uno mismo + compañeros | trigger | uno mismo | cascada |
| [[Tabla_Tenant_Memberships]] | miembros | RPC/trigger: signup, `create_organization_tenant`, `accept_invitation` (🔁 R29) | owner/admin (solo un owner toca filas de owners) | owner/admin, o el propio miembro para abandonar el tenant (el guard protege al último owner) |
| [[Tabla_Tenant_Invitations]] | miembros | owner/admin (`invited_by = uid`) | — | owner/admin |
| [[Tabla_Candidatos]] | miembros | escritores (`uploaded_by = uid`; solo columnas permitidas, 🔁 R27) | escritores (columnas) | owner/admin o quien lo subió |
| [[Tabla_Candidate_Documents]] · [[Tabla_Candidate_Document_Chunks]] | miembros | backend | backend | cascada |
| [[Tabla_Candidate_Analyses]] · [[Tabla_Skills]] · [[Tabla_Candidate_Skills]] | miembros | backend | backend | backend/cascada |
| [[Tabla_Versus_AI]] · [[Tabla_Comparison_Advantages]] | miembros | backend | — | cascada |
| [[Tabla_Candidate_Stage_Events]] | miembros | trigger | — | cascada |
| [[Tabla_AI_Conversations]] | **solo dueño** | backend | — | **dueño** |
| [[Tabla_AI_Messages]] | **solo dueño** | backend | — | cascada |
| [[Tabla_AI_Requests]] | owner/admin | backend | — | cron |
| [[Tabla_Entrevistas]] | miembros | escritores (`scheduled_by = uid`) | escritores (columnas) | owner/admin |
| [[Tabla_Plantillas_Email]] | tenant + sistema | owner/admin (tenant ≠ null; `updated_by` por trigger, 🔁 R30) | owner/admin | owner/admin |
| [[Tabla_Email_Messages]] · [[Tabla_Email_Events]] | miembros | backend | backend | cascada |
| [[Tabla_Subscriptions]] · [[Tabla_Usage_Counters]] | miembros | backend | backend | — |
| [[Tabla_Plans]] · [[Tabla_Plan_Entitlements]] | anon + authenticated | plataforma | plataforma | plataforma |
| [[Tabla_Audit_Logs]] | owner/admin | trigger | — | cascada |
| `platform.*` | — | backend | backend | backend |
| Vista [[Vista_Candidate_List]] | la de las tablas base (`security_invoker`) | — | — | — |

Implementación SQL: [[RLS_Patrones]] · Nombres de cada política: [[Inventario_Catalogo]] · Pruebas: [[Checklist_Verificacion]]
