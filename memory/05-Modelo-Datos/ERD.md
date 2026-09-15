---
tipo: modelo
dominio: modelo-datos
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, erd, modelo]
---

# 🗺️ ERD objetivo (Supabase / PostgreSQL 17)

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "id"
  TENANTS ||--|| TENANT_BRANDING : "1:1"
  TENANTS ||--|| TENANT_SETTINGS : "1:1"
  TENANTS ||--o{ TENANT_MEMBERSHIPS : has
  AUTH_USERS ||--o{ TENANT_MEMBERSHIPS : joins
  TENANTS ||--o{ TENANT_INVITATIONS : sends
  PLANS ||--o{ PLAN_ENTITLEMENTS : defines
  PLANS ||--o{ SUBSCRIPTIONS : priced
  TENANTS ||--o{ SUBSCRIPTIONS : pays
  TENANTS ||--o{ USAGE_COUNTERS : consumes
  TENANTS ||--o{ CANDIDATES : owns
  CANDIDATES ||--o{ CANDIDATE_DOCUMENTS : has
  CANDIDATE_DOCUMENTS ||--o{ CANDIDATE_DOCUMENT_CHUNKS : chunks
  VECTOR_INDEXES ||--o{ CANDIDATE_DOCUMENT_CHUNKS : "indexed in"
  CANDIDATES ||--o{ CANDIDATE_ANALYSES : scored
  PROMPT_TEMPLATES ||--o{ CANDIDATE_ANALYSES : "prompt ver"
  CANDIDATE_ANALYSES ||--o{ CANDIDATE_SKILLS : lists
  SKILLS ||--o{ CANDIDATE_SKILLS : tags
  CANDIDATES ||--o{ CANDIDATE_STAGE_EVENTS : history
  CANDIDATE_ANALYSES ||--o{ CANDIDATE_COMPARISONS : "A or B"
  CANDIDATE_COMPARISONS ||--o{ COMPARISON_ADVANTAGES : lists
  CANDIDATES ||--o{ AI_CONVERSATIONS : "twin"
  AI_CONVERSATIONS ||--o{ AI_MESSAGES : contains
  AI_REQUESTS ||--o{ AI_MESSAGES : produced
  AI_REQUESTS ||--o{ CANDIDATE_ANALYSES : produced
  AI_REQUESTS ||--o{ CANDIDATE_COMPARISONS : produced
  CANDIDATES ||--o{ INTERVIEWS : schedules
  EMAIL_TEMPLATES ||--o{ EMAIL_MESSAGES : renders
  CANDIDATES ||--o{ EMAIL_MESSAGES : receives
  INTERVIEWS ||--o{ EMAIL_MESSAGES : invites
  EMAIL_MESSAGES ||--o{ EMAIL_EVENTS : tracks
  EMAIL_MESSAGES ||--o{ CANDIDATE_STAGE_EVENTS : triggers
  TENANTS ||--o{ AUDIT_LOGS : records
```

## Lectura rápida
- **Tenancy:** [[Tabla_Tenants]] es la raíz de todos los datos de negocio ([[ADR_02_Tenant_Obligatorio]]).
- **Integridad entre tablas:** FKs compuestas `(tenant_id, x_id)` ([[ADR_06_FKs_Compuestas]]). Las referencias a un análisis o documento de un candidato usan FK triple `(tenant_id, x_id, candidate_id)`, así el análisis siempre pertenece a ese candidato ([[Relaciones_y_Cascadas]]).
- **IA:** los artefactos cuelgan de [[Tabla_AI_Requests]] para trazabilidad ([[ADR_05_IA_Solo_Backend]]).
