"""Gateway de Groq y router de proveedores (ADR-15): payload, 429, fallback cruzado y `provider` registrado."""
import json

import pytest

from core.db import system_tx
from domain.prompts import PromptTemplate
from integrations.ai_base import AiError
from integrations.ai_router import AiRouter
from integrations.groq import GroqGateway
from repositories import ai_requests
from repositories.prompts import get_active_prompt
from tests.helpers import ai_result

SCORING_GROQ = PromptTemplate(
    id="00000000-0000-4000-8000-00000000bcda", feature="cv_scoring", version=3,
    model="openai/gpt-oss-120b", system_prompt='Audita. Devuelve {\n  "role": "x"\n}',
    user_prompt_template="CV:\n{cv_text}", temperature=0.1, max_output_tokens=None,
    response_schema={"type": "object"}, provider="groq",
)
TWIN_GROQ = PromptTemplate(
    id="00000000-0000-4000-8000-00000000bcdb", feature="digital_twin", version=2,
    model="openai/gpt-oss-120b", system_prompt="Eres {candidate_name}.",
    user_prompt_template="{user_message}", temperature=0.7, max_output_tokens=1024,
    response_schema=None, provider="groq",
)


class FakeResponse:
    def __init__(self, status_code: int, payload: dict | None = None, headers: dict | None = None) -> None:
        self.status_code = status_code
        self._payload = payload or {}
        self.headers = headers or {}

    def json(self) -> dict:
        return self._payload


class FakeHttp:
    def __init__(self, *outcomes) -> None:
        self.outcomes = list(outcomes)
        self.calls: list[dict] = []

    async def post(self, url, *, json, headers):  # noqa: A002 - firma de httpx
        self.calls.append({"url": url, "json": json, "headers": headers})
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, BaseException):
            raise outcome
        return outcome


def groq_body(content: str, *, finish: str = "stop") -> dict:
    return {
        "model": "openai/gpt-oss-120b",
        "choices": [{"message": {"content": content}, "finish_reason": finish}],
        "usage": {"prompt_tokens": 1000, "completion_tokens": 200, "total_tokens": 1200},
    }


class RecordingSleep:
    def __init__(self) -> None:
        self.delays: list[float] = []

    async def __call__(self, seconds: float) -> None:
        self.delays.append(seconds)


class StubGateway:
    """Gateway mínimo para el router: devuelve o lanza lo que se le encole, y anota qué template recibió."""

    def __init__(self, *outcomes) -> None:
        self.outcomes = list(outcomes)
        self.seen: list[PromptTemplate] = []

    async def generate(self, template, variables, history=None):
        self.seen.append(template)
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, BaseException):
            raise outcome
        return outcome


async def test_payload_modo_json_tokens_y_provider():
    http = FakeHttp(FakeResponse(200, groq_body(json.dumps({"role": "Backend", "score": 72}))))
    result = await GroqGateway(http, "gsk-test").generate(SCORING_GROQ, {"cv_text": "Python {x}"})
    enviado = http.calls[0]

    assert enviado["url"] == "https://api.groq.com/openai/v1/chat/completions"
    assert enviado["headers"]["Authorization"] == "Bearer gsk-test"
    assert enviado["json"]["model"] == "openai/gpt-oss-120b"
    # Llama no soporta json_schema: modo JSON básico y el esquema lo validamos nosotros
    assert enviado["json"]["response_format"] == {"type": "json_object"}
    assert enviado["json"]["messages"][0] == {"role": "system", "content": 'Audita. Devuelve {\n  "role": "x"\n}'}
    assert enviado["json"]["messages"][-1] == {"role": "user", "content": "CV:\nPython {x}"}
    assert "max_completion_tokens" not in enviado["json"]

    assert result.data == {"role": "Backend", "score": 72}
    assert result.provider == "groq"
    assert (result.prompt_tokens, result.output_tokens, result.total_tokens) == (1000, 200, 1200)
    assert result.thinking_tokens is None and len(result.request_sha256) == 64
    # Sin tarifa verificada para gpt-oss-120b, `cost_usd` queda en null a propósito (ADR-15): es
    # preferible un costo vacío a un precio inventado.
    assert result.cost_usd is None


async def test_historial_y_tokens_maximos():
    from integrations.ai_base import ChatTurn

    http = FakeHttp(FakeResponse(200, groq_body("Hola, soy Ana")))
    history = [ChatTurn("user", "¿Quién eres?"), ChatTurn("assistant", "Soy Ana")]
    result = await GroqGateway(http, "gsk-test").generate(
        TWIN_GROQ, {"candidate_name": "Ana", "user_message": "¿Y tu experiencia?"}, history
    )
    enviado = http.calls[0]["json"]
    assert [mensaje["role"] for mensaje in enviado["messages"]] == ["system", "user", "assistant", "user"]
    assert (enviado["max_completion_tokens"], enviado["temperature"]) == (1024, 0.7)
    # Sin response_schema no se pide modo JSON ni se parsea
    assert "response_format" not in enviado and result.data is None


async def test_separa_los_tokens_de_razonamiento():
    """`completion_tokens` de los gpt-oss **incluye** el razonamiento: se separa para que las columnas
    de `ai_requests` signifiquen lo mismo que con Gemini."""
    cuerpo = groq_body("hola")
    cuerpo["usage"]["completion_tokens"] = 200
    cuerpo["usage"]["completion_tokens_details"] = {"reasoning_tokens": 150}

    result = await GroqGateway(FakeHttp(FakeResponse(200, cuerpo)), "gsk-test").generate(
        TWIN_GROQ, {"candidate_name": "Ana", "user_message": "hola"}
    )

    assert (result.output_tokens, result.thinking_tokens) == (50, 150)
    assert result.total_tokens == 1200


async def test_429_respeta_retry_after_y_termina_en_rate_limited():
    sleep = RecordingSleep()
    http = FakeHttp(
        FakeResponse(429, headers={"retry-after": "2"}),
        FakeResponse(429, headers={"retry-after": "900"}),  # se recorta al tope
        FakeResponse(429),
    )
    with pytest.raises(AiError) as agotado:
        await GroqGateway(http, "gsk-test", sleep=sleep).generate(SCORING_GROQ, {"cv_text": "cv"})

    error = agotado.value
    assert (error.code, error.request_status, error.status_code) == ("rate_limited", "rate_limited", 503)
    assert (error.provider, error.attempt_count) == ("groq", 3)
    assert sleep.delays == [2.0, 5.0]


async def test_sin_clave_bloqueo_y_json_invalido():
    with pytest.raises(AiError) as sin_clave:
        await GroqGateway(FakeHttp(), None).generate(SCORING_GROQ, {"cv_text": "cv"})
    assert (sin_clave.value.code, sin_clave.value.status_code) == ("not_configured", 503)

    with pytest.raises(AiError) as bloqueado:
        await GroqGateway(FakeHttp(FakeResponse(200, groq_body("", finish="content_filter"))), "k").generate(
            SCORING_GROQ, {"cv_text": "cv"}
        )
    assert bloqueado.value.request_status == "blocked"

    with pytest.raises(AiError) as invalido:
        await GroqGateway(FakeHttp(FakeResponse(200, groq_body("no es json"))), "k").generate(
            SCORING_GROQ, {"cv_text": "cv"}
        )
    assert invalido.value.code == "invalid_json"

    envuelto = await GroqGateway(
        FakeHttp(FakeResponse(200, groq_body('```json\n{"score": 10}\n```'))), "k"
    ).generate(SCORING_GROQ, {"cv_text": "cv"})
    assert envuelto.data == {"score": 10}


async def test_router_cae_al_otro_proveedor_y_cambia_el_modelo():
    saturado = AiError("saturado", 503, code="rate_limited", request_status="rate_limited", provider="groq")
    groq = StubGateway(saturado)
    google = StubGateway(ai_result("respondió gemini", provider="google", model="gemini-3.5-flash-lite"))
    router = AiRouter({"google": google, "groq": groq})

    result = await router.generate(SCORING_GROQ, {"cv_text": "cv"})

    assert result.provider == "google"
    assert groq.seen[0].model == "openai/gpt-oss-120b"
    # Al cambiar de proveedor hay que cambiar de modelo: Gemini no conoce el nombre del de Groq
    assert google.seen[0].model == "gemini-3.5-flash-lite"
    assert google.seen[0].provider == "google"
    # El prompt no se toca
    assert google.seen[0].system_prompt == SCORING_GROQ.system_prompt


async def test_router_no_cae_ante_errores_que_fallarian_igual():
    invalido = AiError("json inválido", 502, code="invalid_json", provider="groq")
    groq = StubGateway(invalido)
    google = StubGateway(ai_result("no debería llamarse"))
    router = AiRouter({"google": google, "groq": groq})

    with pytest.raises(AiError) as error:
        await router.generate(SCORING_GROQ, {"cv_text": "cv"})

    assert error.value.code == "invalid_json"
    assert google.seen == []


async def test_router_sin_proveedores_y_preferencia_desconocida():
    with pytest.raises(AiError) as vacio:
        await AiRouter({"google": None, "groq": None}).generate(SCORING_GROQ, {"cv_text": "cv"})
    assert vacio.value.code == "not_configured"

    google = StubGateway(ai_result("por defecto"))
    raro = PromptTemplate(**{**SCORING_GROQ.__dict__, "provider": "inexistente"})
    assert (await AiRouter({"google": google}).generate(raro, {"cv_text": "cv"})).provider == "google"


@pytest.mark.asyncio(loop_scope="session")
async def test_ai_requests_registra_quien_respondio(user_factory):
    """Con fallback, `provider` es quien respondió de verdad, no el del template."""
    user = await user_factory()
    async with system_tx() as conn:
        template = await get_active_prompt(conn, "digital_twin")

    resultado_groq = ai_result("hola", provider="groq", model="openai/gpt-oss-120b")
    error_groq = AiError(
        "saturado", 503, code="rate_limited", request_status="rate_limited", provider="groq",
        attempt_count=3, request_sha256="a" * 64,
    )
    async with system_tx() as conn:
        ok_id = await ai_requests.log_success(
            conn, tenant_id=user.tenant_id, template=template, result=resultado_groq, user_id=user.id
        )
        fail_id = await ai_requests.log_failure(
            conn, tenant_id=user.tenant_id, template=template, error=error_groq, user_id=user.id
        )
        filas = await (await conn.execute(
            "select id::text as id, provider, model, status::text as status from public.ai_requests "
            "where id = any(%s::uuid[])",
            ([ok_id, fail_id],),
        )).fetchall()

    por_id = {fila["id"]: fila for fila in filas}
    assert por_id[ok_id]["provider"] == "groq"
    assert por_id[ok_id]["model"] == "openai/gpt-oss-120b"
    assert (por_id[fail_id]["provider"], por_id[fail_id]["status"]) == ("groq", "rate_limited")
    # El template activo del twin es de Groq después de la migración 17
    assert template.provider == "groq"
