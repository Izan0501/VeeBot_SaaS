"""Crea el índice de Pinecone si no existe (reemplaza `init_db.py`).

Uso: `cd server && venv/bin/python scripts/init_pinecone.py`

Las dimensiones y la métrica salen del contrato ([[Contrato_Pinecone]]) y de `platform.vector_indexes`;
el nombre del índice, de `PINECONE_INDEX_NAME`.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from core.settings import get_settings  # noqa: E402
from integrations.embeddings import DIMENSION  # noqa: E402

CLOUD = "aws"
REGION = "us-east-1"
METRIC = "cosine"


def main() -> int:
    settings = get_settings()
    api_key = settings.pinecone_api_key.get_secret_value() if settings.pinecone_api_key else None
    index_name = settings.pinecone_index_name
    if not api_key or not index_name:
        print("❌ Faltan PINECONE_API_KEY o PINECONE_INDEX_NAME en el .env")
        return 1

    from pinecone import Pinecone, ServerlessSpec

    pinecone = Pinecone(api_key=api_key)
    if index_name in pinecone.list_indexes().names():
        print(f"✅ El índice '{index_name}' ya existe")
        return 0

    print(f"⚙️  Creando '{index_name}' ({DIMENSION} dimensiones, {METRIC})…")
    pinecone.create_index(
        name=index_name,
        dimension=DIMENSION,
        metric=METRIC,
        spec=ServerlessSpec(cloud=CLOUD, region=REGION),
    )
    while not pinecone.describe_index(index_name).status["ready"]:
        time.sleep(1)
    print("🚀 Índice listo")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
