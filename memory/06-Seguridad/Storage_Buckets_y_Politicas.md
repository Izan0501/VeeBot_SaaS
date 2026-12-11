---
tipo: seguridad
dominio: seguridad
estado: verificado-local
migracion: 20260914121200_storage.sql
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-15
tags: [veebot, storage, rls]
---

# 🗄️ Storage: buckets y políticas

| Bucket | Público | Límite | MIME | Ruta |
|---|---|---|---|---|
| `cvs` | No | 10 MB | application/pdf | `{tenant_id}/{candidate_id}/{document_id}.pdf` |
| `tenant-assets` | Sí (lectura) | 2 MB | image/png, image/jpeg, image/webp | `{tenant_id}/branding/logo.{ext}` |

> 🔁 **Refinamiento:** en `tenant-assets` no se aceptan SVG. Un SVG servido desde un bucket público puede llevar scripts (XSS).

## Políticas en `storage.objects`
| Política | Operación | Regla |
|---|---|---|
| `cvs_members_read` | SELECT | `bucket_id = 'cvs'` y la primera carpeta es un tenant del que el usuario es miembro |
| — | INSERT/UPDATE/DELETE en `cvs` | Sin política: solo el backend, con secret key o URL de subida firmada |
| `tenant_assets_admin_select` | SELECT | Owner/admin en su carpeta (necesario para hacer upsert) |
| `tenant_assets_admin_insert` / `update` / `delete` | escritura | `bucket_id = 'tenant-assets'` y la carpeta pertenece a un tenant donde el usuario es owner/admin |

- La lectura pública de `tenant-assets` la da la URL pública del bucket. Para `anon` no hay política de SELECT, así que nadie puede listar el contenido.
- En [[Tabla_Candidate_Documents]], un CHECK exige que `storage_path` empiece con `{tenant_id}/{candidate_id}/`. Es una segunda barrera además de la política.
- Al borrar un documento se encola `storage_cleanup` ([[Colas_pgmq]]).
- ✅ Comportamiento verificado con tests del backend (`server/tests/test_integrations_supabase.py`, 2026-09-15):
  - `cvs`: el backend sube con la secret key y un duplicado da 409. El miembro del tenant lee su CV, otro usuario no. Un usuario no puede subir directamente. La URL firmada funciona.
  - `tenant-assets`: el owner sube en su carpeta, otro usuario no. SVG rechazado. El logo se lee por la URL pública.

Ver [[Tabla_Tenant_Branding]] · [[RLS_Matriz]]
