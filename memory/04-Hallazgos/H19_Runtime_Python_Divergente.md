---
tipo: hallazgo
dominio: operacion
severidad: media
estado: abierto
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-15
tags: [veebot, hallazgo, python, docker, dependencias]
---

# H19 · Runtime de Python divergente y dependencias sin versión

## Evidencia
- `server/Dockerfile:1`: `FROM python:3.9-slim`. Python 3.9 dejó de recibir parches de seguridad en octubre de 2025.
- `server/venv` (verificado el 2026-09-15) usa Python 3.14.4 con fastapi 0.136.0, starlette 1.0.0, pydantic 2.13.2, torch 2.11.0, pinecone 8.1.2 y google-genai 2.10.0.
- `server/requirements.txt` no fija versiones, salvo `bcrypt==4.0.1`.

## Impacto
- La imagen de Docker y el entorno local resuelven versiones distintas de las mismas librerías. Con 3.9, pip retrocede a versiones viejas (torch 2.11 ya no se publica para 3.9) y el comportamiento puede diferir entre local y contenedor.
- Los builds no son reproducibles: cada `pip install` puede traer otra versión.

## Resolución
- En `refactor/backend-supabase-data-layer` ([[Ramas_Git]]): Dockerfile y venv con la misma versión de Python (3.14) y `requirements.txt` con versiones fijas.
- Avance (2026-09-15, checkpoint 2): `requirements.txt` ya tiene versiones fijas y los tests usan `requirements-dev.txt`. Falta alinear el Dockerfile (checkpoint 5).
- Ver [[Stack_Tecnologico]].
