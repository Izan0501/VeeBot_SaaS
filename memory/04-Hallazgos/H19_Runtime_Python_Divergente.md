---
tipo: hallazgo
dominio: operacion
severidad: media
estado: cerrado
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-16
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

## Resolución ✅ (checkpoint 5, 2026-09-16)
- `requirements.txt` con versiones fijas desde el checkpoint 2; las de desarrollo, en `requirements-dev.txt`.
- Dockerfile en `python:3.14-slim`, sin `build-essential` (todo resuelve por wheels), con usuario sin privilegios y sin `--reload` en la imagen.
- **Verificado construyendo la imagen** (`docker compose build server`, 1,42 GB): dentro del contenedor corre `python 3.14.7`, `fastapi 0.136.0`, `psycopg 3.3.5` y `torch 2.11.0+cpu`, las mismas versiones que el venv local.
- Se retiraron del `requirements.txt` `pymongo`, `python-jose`, `passlib`, `bcrypt`, `apscheduler`, `requests`, `pdfplumber` y `python-dotenv`, junto con los módulos que los usaban.
- Ver [[Stack_Tecnologico]].
