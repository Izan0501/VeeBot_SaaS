---
tipo: estado-actual
dominio: email
estado: legacy
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, email, legacy]
---

# Emails (estado actual)

- **Transporte:** `smtplib` con `smtp.gmail.com:587` y STARTTLS; credenciales `SMTP_EMAIL` y `SMTP_PASSWORD`.
- **Wrapper HTML:** `_email_html` (`communications.py:18-107`), maquetado con tablas y estilos inline.

| Envío | Ruta | Destinatario | Datos |
|---|---|---|---|
| Reporte de talento | POST `/premium/send-report` | `target_email` arbitrario | nombre, rol, score, skills, summary |
| Plantilla al candidato | POST `/email/send-candidate` | email del candidato o, si falta, del reclutador | plantilla `interview` o `rejection` + cambio de `status` |
| Formulario de contacto | POST `/contact` | `SMTP_EMAIL` | nombre, email, mensaje |

## Plantillas
- Por usuario en `users.email_templates`; si no hay, se usan defaults en código (`communications.py:200-209`).
- Placeholders: `{name}`, `{role}`, `{score}`, `{company}` (fijo en `"VeeBot Corp"`, `communications.py:269`).

## Problemas
- No hay registro de envíos, ni reintentos, ni estados.
- HTML sin escapar ([[H18_HTML_Injection_Emails]]).
- IDOR en los envíos ([[H02_IDOR_Endpoints]]).

Destino: [[Flujo_Emails]] · [[Tabla_Plantillas_Email]] · [[Tabla_Email_Messages]]
