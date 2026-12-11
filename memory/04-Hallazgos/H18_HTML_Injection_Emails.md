---
tipo: hallazgo
dominio: email
severidad: alta
estado: cerrado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
tags: [veebot, hallazgo, email, xss]
---

# H18 · Inyección de HTML en emails

## Evidencia
- `send-report` interpola `candidate['name']`, `role`, skills y `summary` en el HTML (`communications.py:144-170`).
- `send-candidate` interpola el body de la plantilla y el nombre (`communications.py:279-347`).
- `/contact` interpola `firstName`, `lastName`, `email` y `message` sin escapar (`communications.py:382-425`).
- El nombre del candidato sale del nombre del archivo y el summary sale de la IA: ambos los controla un tercero.

## Impacto
Phishing o contenido engañoso enviado desde el dominio de VeeBot; posible HTML malicioso en el buzón de soporte.

## Resolución ✅ (checkpoint 5, 2026-09-16)
- `server/domain/email_render.py` escapa **todos** los valores con `html.escape` antes de armar el HTML, y el asunto viaja en texto plano sin CR/LF (también evita inyección de cabeceras SMTP).
- `email_messages.body_html_rendered` guarda el HTML ya escapado ([[Flujo_Emails]]).
- Verificado en `server/tests/test_api_emails.py`: un CV llamado `ana_<script>alert(1)</script>.pdf` sale como `&lt;script&gt;` en el cuerpo, y un mensaje de contacto con `<b>` queda escapado.
- La rama `fix/email-html-escaping` queda absorbida por el refactor del backend ([[Ramas_Git]]).
