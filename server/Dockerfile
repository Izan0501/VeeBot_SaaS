# Misma versión que el venv local, para que la imagen y el desarrollo resuelvan lo mismo (H19)
FROM python:3.14-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# ca-certificates para TLS con Supabase, Gemini, Pinecone y SMTP.
# No hace falta build-essential: psycopg[binary], torch (índice CPU) y el resto traen wheels.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .

# No corre como root: si el contenedor se compromete, no escribe fuera de /app
RUN useradd --create-home --uid 1000 veebot && chown -R veebot:veebot /app
USER veebot

EXPOSE 8000

# docker-compose sobreescribe este comando (uvicorn --reload en el server, `python -m workers` en el worker)
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
