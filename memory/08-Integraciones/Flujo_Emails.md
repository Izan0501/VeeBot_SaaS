---
tipo: flujo
dominio: email
estado: aprobado
rama: refactor/db-structure
actualizado: 2026-09-15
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
