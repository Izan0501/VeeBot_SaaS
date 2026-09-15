---
tipo: hallazgo
dominio: email
severidad: alta
estado: abierto
rama: refactor/db-structure
actualizado: 2026-09-14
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

## Resolución
- `email_messages.body_html_rendered` se genera con escape ([[Flujo_Emails]]).
- Rama `fix/email-html-escaping` ([[Ramas_Git]]).
