"""Chunking por tokens del tokenizer de MiniLM (Pipeline_Vectorial, H07).

Ventanas de 200 tokens con 30 de solapamiento y offsets de caracteres sobre `extracted_text`, que es lo
que se guarda en `candidate_document_chunks`: el texto no se duplica. MiniLM trunca a 256 tokens contando
[CLS] y [SEP], así que 200 deja margen.
"""
import hashlib
from dataclasses import dataclass
from typing import Any, Protocol

CHUNK_TOKENS = 200
OVERLAP_TOKENS = 30


@dataclass(frozen=True)
class Chunk:
    index: int
    char_start: int
    char_end: int
    token_count: int
    content_sha256: str


class OffsetsTokenizer(Protocol):
    def __call__(self, text: str, **kwargs: Any) -> Any: ...


def chunk_text(
    text: str,
    tokenizer: OffsetsTokenizer,
    *,
    chunk_tokens: int = CHUNK_TOKENS,
    overlap: int = OVERLAP_TOKENS,
) -> list[Chunk]:
    if not 0 <= overlap < chunk_tokens:
        raise ValueError("overlap debe ser menor que chunk_tokens")
    encoding = tokenizer(text, add_special_tokens=False, return_offsets_mapping=True, verbose=False)
    offsets = [(start, end) for start, end in encoding["offset_mapping"] if end > start]

    chunks: list[Chunk] = []
    for first in range(0, len(offsets), chunk_tokens - overlap):
        window = offsets[first:first + chunk_tokens]
        char_start, char_end = window[0][0], window[-1][1]
        digest = hashlib.sha256(text[char_start:char_end].encode("utf-8")).hexdigest()
        chunks.append(Chunk(len(chunks), char_start, char_end, len(window), digest))
        if first + chunk_tokens >= len(offsets):
            break
    return chunks
