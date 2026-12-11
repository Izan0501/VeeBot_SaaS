---
tipo: flujo
dominio: email
estado: implementado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
tags: [veebot, email, outbox]
---

# ✉️ Flujo de emails

1. **Permiso y cuota:** se verifica el candidato con el cliente del usuario y se ejecuta `consume_quota(tenant, 'emails_sent')`, que en starter está deshabilitada.
2. **Plantilla:** la del tenant (`template_key`, `locale`) o, si no hay, la del sistema (`tenant_id IS NULL`) ([[Tabla_Plantillas_Email]]).
3. **Variables:**
   - `{name}` = `candidates.full_name`
   - `{role}` = `inferred_role` del análisis vigente
   - `{score}` = `score` del análisis vigente
   - `{company}` = `tenants.name` (corrige el valor fijo "VeeBot Corp")
4. **Render:** los valores se **escapan** antes de insertarlos en el HTML ([[H18_HTML_Injection_Emails]]). Se inserta [[Tabla_Email_Messages]] en estado `queued` y se hace `pgmq.send('email_outbox', {email_message_id})`.
5. **Worker:** pasa a `sending`, envía por el proveedor y marca `sent` con `provider_message_id`, o `failed` con reintentos y backoff.
6. **Efecto en el pipeline**, en la misma transacción que el paso 4:
   - `interview_invitation`: [[Tabla_Entrevistas]] en `proposed`, `set_config('app.stage_reason','email_interview', true)`, `set_config('app.stage_email_message_id', :id, true)` y `pipeline_stage = interview`.
   - `rejection`: `pipeline_stage = rejected` con motivo `email_rejection`.
7. **Reporte de talento:** plantilla `talent_report` a un destino arbitrario, solo owner/admin.

Estado actual: [[Email_Actual]]. Proveedor transaccional: rama `feature/email-provider` ([[Ramas_Git]]).

## Detalles de implementación (checkpoint 5)
- **`GET /settings/templates`** devuelve la forma legacy `{rejection: {subject, body}, interview: {subject, body}}`: `interview` ↔ `interview_invitation` y `body` ↔ `body_text`. Si el tenant no tiene plantilla, se devuelve la del sistema.
- **`POST /settings/templates`** hace upsert de las del tenant con `user_tx` (la RLS limita a owner/admin) sobre `(tenant_id, template_key, locale)`. Nunca toca las del sistema, porque la política exige `tenant_id` no nulo.
- **Render escapado** ([[H18_HTML_Injection_Emails]]): cada valor pasa por `html.escape` **antes** de entrar en la plantilla HTML, y el cuerpo se convierte a párrafos después de escapar. El `subject` viaja en texto plano. Se valida que los marcadores usados estén en `allowed_variables`.
- **`POST /email/send-candidate`**: el `status` legacy `Entrevista`/`Rechazado` se traduce a `pipeline_stage` `interview`/`rejected`; con `interview_invitation` se crea la entrevista en `proposed` y se apunta `email_messages.interview_id`. Todo en una transacción con la cuota y el `pgmq.send`.
- **`POST /premium/send-report`**: plantilla `talent_report` a un destino arbitrario, solo owner/admin, y exige análisis vigente del candidato.
- **`POST /contact`**: endpoint público; guarda en [[Tabla_Contact_Submissions]] (esquema `platform`, solo backend) y encola el aviso a `SMTP_EMAIL` con los valores escapados.
- **Worker `email_outbox`**: `queued` → `sending` → `sent` (con `sent_at`) o `failed` con `attempts` y `last_error`. El envío SMTP corre en un hilo aparte porque `smtplib` es síncrono. Sin `SMTP_EMAIL`/`SMTP_PASSWORD` el mensaje queda `failed` con el motivo, así el entorno local no necesita credenciales.
- **Cuota primero**: `emails_sent` se consume antes de renderizar; en starter está deshabilitada y responde 403 con el `detail` que ya muestra la UI ([[Contrato_API_Compat]]).
