---
tipo: migracion
dominio: migracion
estado: pendiente
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, etl, runbook]
---

# 🛠️ Runbook ETL (script aparte e idempotente)

> Es un script de Python separado de la app. Se ejecuta con `DATABASE_URL` y la secret key. **Nunca** guarda datos personales en la bóveda.

1. **Mapa de IDs:** `migration.id_map(collection text, mongo_id text, new_id uuid, primary key (collection, mongo_id))` en un esquema no expuesto.
2. **Orden de carga:**
   1. `tenants`
   2. usuarios: `auth.admin.createUser({ id, email, password_hash, email_confirm: true, user_metadata: { signup_intent: 'invited' } })`. Así el trigger no crea un tenant personal; se crea explícitamente cuando corresponde.
   3. tenants personales
   4. memberships
   5. settings, branding y plantillas
   6. suscripciones
   7. candidatos
   8. documentos (PDF a Storage + re-extracción + sha256)
   9. análisis (prompt `cv_scoring` v1) y skills
   10. conversaciones y mensajes
   11. `usage_counters`
3. **PDFs:** `server/uploads/{user_id}_{filename}` → `cvs/{tenant}/{candidate}/{doc}.pdf`. Se vuelve a extraer el texto porque `text_preview` solo tiene 200 caracteres ([[H08_Texto_CV_Perdido]]).
4. **Vectores:** chunking + cola `vector_sync`; validar los conteos por namespace ([[Pipeline_Vectorial]]).
5. **Verificación:** conteos por tenant (Mongo vs Postgres), muestra de scores, tests cross-tenant ([[Checklist_Verificacion]]).
6. **Cutover:**
   1. Mongo en solo lectura.
   2. Carga del delta final.
   3. Cambio de variables de entorno ([[Variables_Entorno]]).
   4. A los 30 días: eliminar `legacy_mongo_id`, el esquema `migration` y los namespaces viejos de Pinecone.

Ver [[Mapeo_Mongo_SQL]]
