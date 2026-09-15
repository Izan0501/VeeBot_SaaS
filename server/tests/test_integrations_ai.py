"""GeminiGateway con un cliente falso (reintentos, errores, JSON, bloqueo, registro en ai_requests) y PineconeStore."""
import json
from types import SimpleNamespace

import pytest

from core.db import system_tx
from domain.prompts import PromptTemplate
from integrations.gemini import ChatTurn, GeminiError, GeminiGateway, estimate_cost_usd
from integrations.pinecone_store import PineconeStore, VectorRecord, candidate_prefix, vector_id
from repositories import ai_requests
from repositories.prompts import get_active_prompt

SCORING = PromptTemplate(
    id="00000000-0000-4000-8000-00000000abcd", feature="cv_scoring", version=2, model="gemini-2.5-flash",
    system_prompt='Audita. Devuelve {\n  "role": "x"\n}', user_prompt_template="CV:\n{cv_text}",
    temperature=0.1, max_output_tokens=None, response_schema={"type": "object"},
)
TWIN = PromptTemplate(
    id="00000000-0000-4000-8000-00000000abce", feature="digital_twin", version=1, model="gemini-2.5-flash",
    system_prompt="Eres {candidate_name}. CV: {cv_context}", user_prompt_template="{user_message}",
    temperature=0.7, max_output_tokens=1024, response_schema=None,
)


class ApiError(Exception):
    def __init__(self, code: int) -> None:
        super().__init__(f"HTTP {code}")
        self.code = code


class FakeModels:
    def __init__(self, outcomes) -> None:
        self.outcomes = list(outcomes)
        self.calls = []

    async def generate_content(self, *, model, contents, config):
        self.calls.append(SimpleNamespace(model=model, contents=contents, config=config))
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, BaseException):
            raise outcome
        return outcome


def fake_client(*outcomes):
    return SimpleNamespace(aio=SimpleNamespace(models=FakeModels(outcomes)))


def fake_response(text: str, *, finish: str = "STOP"):
    return SimpleNamespace(
        text=text,
        candidates=[SimpleNamespace(finish_reason=SimpleNamespace(name=finish))],
        usage_metadata=SimpleNamespace(
            prompt_token_count=1000, candidates_token_count=200, thoughts_token_count=100,
            cached_content_token_count=None, total_token_count=1300,
        ),
        prompt_feedback=None,
    )


class RecordingSleep:
    def __init__(self) -> None:
        self.delays: list[float] = []

    async def __call__(self, seconds: float) -> None:
        self.delays.append(seconds)


async def test_json_con_tokens_costo_y_configuracion():
    client = fake_client(fake_response(json.dumps({"role": "Backend", "score": 72})))
    result = await GeminiGateway(client).generate(SCORING, {"cv_text": "Python {x}"})
    call = client.aio.models.calls[0]
    assert result.data == {"role": "Backend", "score": 72}
    assert (result.prompt_tokens, result.output_tokens, result.thinking_tokens, result.total_tokens) == (1000, 200, 100, 1300)
    assert result.attempt_count == 1 and len(result.request_sha256) == 64
    assert result.cost_usd == estimate_cost_usd("gemini-2.5-flash", 1000, 200, 100)
    assert call.config.response_mime_type == "application/json"
    assert call.config.system_instruction == 'Audita. Devuelve {\n  "role": "x"\n}'
    assert call.contents[-1].parts[0].text == "CV:\nPython {x}"


async def test_reintenta_429_y_503_con_backoff():
    sleep = RecordingSleep()
    result = await GeminiGateway(fake_client(ApiError(429), ApiError(503), fake_response('{"ok": true}')), sleep=sleep).generate(
        SCORING, {"cv_text": "cv"}
    )
    assert result.attempt_count == 3 and sleep.delays == [1.5, 3.0]


async def test_429_agotado_y_error_no_transitorio():
    with pytest.raises(GeminiError) as exhausted:
        await GeminiGateway(fake_client(*[ApiError(429)] * 3), sleep=RecordingSleep()).generate(SCORING, {"cv_text": "cv"})
    error = exhausted.value
    assert (error.code, error.request_status, error.status_code, error.attempt_count) == ("rate_limited", "rate_limited", 503, 3)

    with pytest.raises(GeminiError) as client_error:
        await GeminiGateway(fake_client(ApiError(400)), sleep=RecordingSleep()).generate(SCORING, {"cv_text": "cv"})
    error = client_error.value
    assert (error.request_status, error.attempt_count, error.http_status) == ("failed", 1, 400)


async def test_json_invalido_markdown_y_bloqueo():
    with pytest.raises(GeminiError) as invalid:
        await GeminiGateway(fake_client(fake_response("no es json"))).generate(SCORING, {"cv_text": "cv"})
    assert invalid.value.code == "invalid_json"

    wrapped = await GeminiGateway(fake_client(fake_response('```json\n{"score": 10}\n```'))).generate(SCORING, {"cv_text": "cv"})
    assert wrapped.data == {"score": 10}

    with pytest.raises(GeminiError) as blocked:
        await GeminiGateway(fake_client(fake_response("", finish="SAFETY"))).generate(SCORING, {"cv_text": "cv"})
    assert blocked.value.request_status == "blocked"


async def test_historial_sin_esquema_y_sin_cliente():
    client = fake_client(fake_response("Hola, soy Ana"))
    history = [ChatTurn("user", "¿Quién eres?"), ChatTurn("assistant", "Soy Ana")]
    variables = {"candidate_name": "Ana", "cv_context": "Python", "user_message": "¿Y tu experiencia?"}
    result = await GeminiGateway(client).generate(TWIN, variables, history)
    call = client.aio.models.calls[0]
    assert result.data is None and result.text == "Hola, soy Ana"
    assert [content.role for content in call.contents] == ["user", "model", "user"]
    assert (call.config.max_output_tokens, call.config.temperature) == (1024, 0.7)

    with pytest.raises(GeminiError) as not_configured:
        await GeminiGateway(None).generate(SCORING, {"cv_text": "cv"})
    assert not_configured.value.status_code == 503


@pytest.mark.asyncio(loop_scope="session")
async def test_registro_en_ai_requests(user_factory):
    user = await user_factory()
    async with system_tx() as conn:
        template = await get_active_prompt(conn, "cv_scoring")
    ok = await GeminiGateway(fake_client(fake_response('{"score": 50}'))).generate(template, {"cv_text": "cv"})
    with pytest.raises(GeminiError) as failure:
        await GeminiGateway(fake_client(*[ApiError(429)] * 3), sleep=RecordingSleep()).generate(template, {"cv_text": "cv"})

    async with system_tx() as conn:
        ok_id = await ai_requests.log_success(conn, tenant_id=user.tenant_id, template=template, result=ok, user_id=user.id)
        fail_id = await ai_requests.log_failure(conn, tenant_id=user.tenant_id, template=template, error=failure.value, user_id=user.id)
        rows = await (await conn.execute(
            "select id::text as id, status::text as status, prompt_tokens, thinking_tokens, total_tokens, "
            "cost_usd::float8 as cost, error_code, attempt_count from public.ai_requests "
            "where id = any(%s::uuid[]) order by attempt_count",
            ([ok_id, fail_id],),
        )).fetchall()
    assert rows[0] == {
        "id": ok_id, "status": "succeeded", "prompt_tokens": 1000, "thinking_tokens": 100, "total_tokens": 1300,
        "cost": ok.cost_usd, "error_code": None, "attempt_count": 1,
    }
    assert (rows[1]["id"], rows[1]["status"], rows[1]["error_code"], rows[1]["attempt_count"]) == (fail_id, "rate_limited", "rate_limited", 3)


class NamespaceNotFound(Exception):
    status = 404


class FakeIndex:
    def __init__(self) -> None:
        self.vectors: dict[tuple[str, str], dict] = {}
        self.upsert_calls = 0
        self.last_query: dict | None = None
        self.missing_namespaces: set[str] = set()

    def upsert(self, *, vectors, namespace):
        self.upsert_calls += 1
        for vector in vectors:
            self.vectors[(namespace, vector["id"])] = vector

    def query(self, **kwargs):
        self.last_query = kwargs
        return SimpleNamespace(matches=[SimpleNamespace(id="cand#c1#doc#d1#chunk#0", score=0.91)])

    def list(self, *, prefix, namespace):
        ids = sorted(vid for ns, vid in self.vectors if ns == namespace and vid.startswith(prefix))
        for start in range(0, len(ids), 2):
            yield ids[start:start + 2]

    def delete(self, *, namespace, ids=None, delete_all=False):
        if delete_all:
            if namespace in self.missing_namespaces:
                raise NamespaceNotFound("Namespace not found")
            self.vectors = {key: value for key, value in self.vectors.items() if key[0] != namespace}
            return
        for vid in ids:
            self.vectors.pop((namespace, vid), None)


def _records(candidate_id: str, document_id: str, count: int) -> list[VectorRecord]:
    return [VectorRecord(candidate_id, document_id, index, "a" * 64, [0.1, 0.2, 0.3]) for index in range(count)]


def test_pinecone_upsert_con_contrato_de_ids_y_metadata(monkeypatch):
    monkeypatch.setattr("integrations.pinecone_store.UPSERT_BATCH", 2)
    index = FakeIndex()
    assert PineconeStore(index).upsert("tenant-1", _records("c1", "d1", 5)) == 5
    assert index.upsert_calls == 3
    stored = index.vectors[("tenant-1", vector_id("c1", "d1", 4))]
    assert stored["id"] == "cand#c1#doc#d1#chunk#4"
    assert set(stored["metadata"]) == {"tenant_id", "candidate_id", "document_id", "chunk_index", "embedding_model", "content_sha256"}


def test_pinecone_query_filtra_por_candidato():
    index = FakeIndex()
    [match] = PineconeStore(index).query("tenant-1", [0.1, 0.2], top_k=6, candidate_id="c1")
    assert match.id == "cand#c1#doc#d1#chunk#0" and match.score == pytest.approx(0.91)
    assert index.last_query["namespace"] == "tenant-1"
    assert index.last_query["filter"] == {"candidate_id": {"$eq": "c1"}}


def test_pinecone_borrado_por_prefijo_y_namespace():
    index = FakeIndex()
    store = PineconeStore(index)
    store.upsert("tenant-1", _records("c1", "d1", 3) + _records("c10", "d2", 2))
    store.upsert("tenant-2", _records("c1", "d9", 1))

    assert store.delete_prefix("tenant-1", candidate_prefix("c1")) == 3
    assert sorted(vid for ns, vid in index.vectors if ns == "tenant-1") == ["cand#c10#doc#d2#chunk#0", "cand#c10#doc#d2#chunk#1"]
    assert ("tenant-2", "cand#c1#doc#d9#chunk#0") in index.vectors

    index.missing_namespaces.add("tenant-3")
    store.delete_namespace("tenant-3")
    store.delete_namespace("tenant-2")
    assert not any(ns == "tenant-2" for ns, _ in index.vectors)
