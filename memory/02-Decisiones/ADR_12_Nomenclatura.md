---
tipo: adr
dominio: modelo-datos
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, convenciones]
---

# ADR-12 · Nomenclatura

- **SQL:** inglés, `snake_case`, tablas en plural (`candidate_analyses`), FKs `<entidad>_id`.
- **Notas Obsidian:** en español. Tablas `[[Tabla_*]]`, decisiones `[[ADR_*]]`, hallazgos `[[H*]]`, flujos `[[Flujo_*]]`.
- **Migraciones:** `supabase/migrations/YYYYMMDDHHMMSS_descripcion.sql` ([[Migraciones_SQL]]).
- **Políticas RLS:** nombre descriptivo `<quién>_<acción>_<tabla>` (por ejemplo `members_select_candidates`).
- **Funciones:** los helpers de seguridad van en `private.*`; las RPC públicas llevan un verbo (`create_organization_tenant`).

## Relacionado
[[Convenciones]] · [[ADR_10_Esquemas]]
