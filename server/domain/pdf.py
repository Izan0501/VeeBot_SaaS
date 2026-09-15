"""Extracción de texto de CVs en PDF con pypdf (reemplaza `utils.robust_extract`)."""
import io
import logging
from dataclasses import dataclass

from pypdf import PdfReader

logger = logging.getLogger("veebot.pdf")

PDF_SIGNATURE = b"%PDF-"
MIN_TEXT_CHARS = 50
EXTRACTION_METHOD = "pypdf"


@dataclass(frozen=True)
class Extraction:
    text: str
    ok: bool  # False: PDF ilegible o sin texto extraíble (escaneado)


def looks_like_pdf(content: bytes) -> bool:
    # La especificación admite la cabecera dentro de los primeros 1024 bytes
    return PDF_SIGNATURE in content[:1024]


def clean_text(text: str) -> str:
    # Postgres no admite NUL en columnas text
    return text.replace("\x00", "")


def extract_text(content: bytes) -> Extraction:
    if not looks_like_pdf(content):
        return Extraction("", False)
    try:
        reader = PdfReader(io.BytesIO(content))
        pages = [page.extract_text() or "" for page in reader.pages]
    except Exception as exc:  # pypdf lanza errores muy variados ante PDFs dañados
        logger.warning("PDF ilegible: %s", type(exc).__name__)
        return Extraction("", False)
    text = clean_text("\n".join(page for page in pages if page))
    if len(text.strip()) < MIN_TEXT_CHARS:
        return Extraction("", False)
    return Extraction(text, True)
