---
tipo: adr
dominio: seguridad
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, adr, esquemas, supabase]
---

# ADR-10 · Organización de esquemas

| Esquema | Expuesto en la API | Contenido |
|---|---|---|
| `public` | ✅ | Tablas de negocio, todas con RLS ([[RLS_Base_y_Grants]]) |
| `private` | ❌ | Helpers `security definer` para RLS, cuotas y triggers ([[RLS_Patrones]], [[Cuota_Atomica]]) |
| `platform` | ❌ | Datos internos: [[Tabla_Prompt_Templates]], [[Tabla_Vector_Indexes]], [[Tabla_Billing_Webhook_Events]], [[Tabla_Contact_Submissions]], [[Tabla_Reserved_Subdomains]] |
| `pgmq` | ❌ | Colas ([[Colas_pgmq]]) |
| `extensions` | ❌ | `citext`, `pg_trgm`, `moddatetime` |

Verificado en `supabase/config.toml`: `[api] schemas = ["public", "graphql_public"]`.

## Relacionado
[[ADR_12_Nomenclatura]] · [[Migraciones_SQL]]
