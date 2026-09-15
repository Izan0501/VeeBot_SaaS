"""Embeddings con all-MiniLM-L6-v2 (384 dimensiones) y su tokenizer, cargados una vez por proceso.

El modelo se descarga de Hugging Face la primera vez que se usa.
"""
import asyncio
import threading
from functools import lru_cache
from typing import Any

MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
DIMENSION = 384


@lru_cache(maxsize=1)
def load_tokenizer(model_name: str = MODEL_NAME) -> Any:
    from transformers import AutoTokenizer

    return AutoTokenizer.from_pretrained(model_name)


class Embedder:
    def __init__(self, model_name: str = MODEL_NAME) -> None:
        self.model_name = model_name
        self._model: Any = None
        self._lock = threading.Lock()

    def _load(self) -> Any:
        if self._model is None:
            with self._lock:
                if self._model is None:
                    from sentence_transformers import SentenceTransformer

                    self._model = SentenceTransformer(self.model_name)
        return self._model

    def embed(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        vectors = self._load().encode(texts, batch_size=32, convert_to_numpy=True, show_progress_bar=False)
        return [vector.tolist() for vector in vectors]

    async def embed_async(self, texts: list[str]) -> list[list[float]]:
        return await asyncio.to_thread(self.embed, texts)
