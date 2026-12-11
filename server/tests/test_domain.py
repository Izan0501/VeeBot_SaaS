"""Lógica pura: chunking con offsets, render de prompts y extracción de PDF."""
import hashlib
import re

import pytest

from core.db import system_tx
from domain.chunking import chunk_text
from domain.pdf import clean_text, extract_text, looks_like_pdf
from domain.prompts import MissingPromptVariable, placeholders, render_prompt
from repositories.prompts import get_active_prompt
from tests.helpers import make_pdf


class WhitespaceTokenizer:
    def __call__(self, text, **kwargs):
        return {"offset_mapping": [(match.start(), match.end()) for match in re.finditer(r"\S+", text)]}


def test_chunks_con_solapamiento_y_offsets():
    text = " ".join(f"palabra{i}" for i in range(450))
    chunks = chunk_text(text, WhitespaceTokenizer())
    assert [chunk.token_count for chunk in chunks] == [200, 200, 110]
    assert [chunk.index for chunk in chunks] == [0, 1, 2]
    assert text[chunks[1].char_start:].startswith("palabra170 ")
    assert chunks[-1].char_end == len(text)
    for chunk in chunks:
        expected = hashlib.sha256(text[chunk.char_start:chunk.char_end].encode()).hexdigest()
        assert chunk.content_sha256 == expected


def test_chunks_de_texto_vacio_y_corto():
    assert chunk_text("   \n ", WhitespaceTokenizer()) == []
    [single] = chunk_text("hola mundo", WhitespaceTokenizer())
    assert (single.char_start, single.char_end, single.token_count) == (0, 10, 2)


@pytest.mark.model
def test_tokenizer_minilm_no_supera_256_tokens():
    from integrations.embeddings import load_tokenizer

    tokenizer = load_tokenizer()
    text = "Desarrolladora backend con 6 años en Python, FastAPI y PostgreSQL; lideró la migración a Kubernetes. " * 150
    chunks = chunk_text(text, tokenizer)
    assert len(chunks) > 1 and all(1 <= chunk.token_count <= 200 for chunk in chunks)
    for chunk in chunks:
        assert len(tokenizer(text[chunk.char_start:chunk.char_end])["input_ids"]) <= 256


def test_render_respeta_llaves_json_y_no_reescanea_valores():
    template = 'Devuelve {\n  "role": "x"\n}\nCV:\n{cv_text}'
    rendered = render_prompt(template, {"cv_text": "tengo {user_message}"})
    assert rendered == 'Devuelve {\n  "role": "x"\n}\nCV:\ntengo {user_message}'


def test_render_con_variable_faltante():
    with pytest.raises(MissingPromptVariable):
        render_prompt("Hola {candidate_name}", {})


FEATURE_VARIABLES = {
    "cv_scoring": {"cv_text"},
    "versus": {f"candidate_{side}_{name}" for side in ("a", "b") for name in ("name", "role", "score", "skills", "summary")},
    "digital_twin": {"candidate_name", "cv_context", "user_message"},
    "dashboard_assistant": {"candidates_context", "user_message"},
}


@pytest.mark.asyncio(loop_scope="session")
async def test_prompts_activos_usan_las_variables_esperadas(db_pool):
    async with system_tx() as conn:
        for feature, expected in FEATURE_VARIABLES.items():
            template = await get_active_prompt(conn, feature)
            found = placeholders(template.system_prompt) | placeholders(template.user_prompt_template or "")
            assert found == expected, feature
            render_prompt(template.system_prompt, dict.fromkeys(expected, "x"))


def test_pdf_extrae_texto():
    pdf = make_pdf("Ana Perez\nBackend Developer con 6 anios de experiencia en Python y FastAPI\nPostgreSQL, Docker y AWS")
    result = extract_text(pdf)
    assert looks_like_pdf(pdf)
    assert result.ok and "Backend Developer" in result.text


def test_pdf_invalido_o_sin_texto():
    assert extract_text(b"esto no es un pdf").ok is False
    assert extract_text(make_pdf("Hola")).ok is False
    assert extract_text(b"%PDF-1.4\nbasura").ok is False
    assert clean_text("a\x00b") == "ab"
