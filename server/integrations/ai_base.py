"""Base común de los gateways de IA (ADR-15).

Gemini y Groq devuelven lo mismo (`AiResult`) y fallan igual (`AiError`), así que el resto del backend
no sabe ni le importa quién respondió: el proveedor lo elige `ai_router` según `PromptTemplate.provider`.
Acá vive todo lo que no depende del SDK de cada proveedor.
"""
import hashlib
import json
from dataclasses import dataclass
from typing import Any

from core.errors import ServiceError

RETRYABLE_HTTP_STATUS = frozenset({429, 500, 502, 503, 504})
# Precio de lista estimado por millón de tokens: (entrada, salida + thinking). Revisar al cambiar de modelo.
# `gemini-3.5-flash-lite` (el activo desde la migración 17) todavía **no tiene tarifa verificada acá**: sin
# entrada en esta tabla `estimate_cost_usd` devuelve null y `ai_requests.cost_usd` queda vacío, que es
# preferible a inventar un precio. Los modelos 2.5 se conservan por los análisis ya registrados.
PRICES_PER_MILLION_USD: dict[str, tuple[float, float]] = {
    "gemini-2.5-flash": (0.30, 2.50),
    "gemini-2.5-flash-lite": (0.10, 0.40),
    "llama-3.3-70b-versatile": (0.59, 0.79),
}


@dataclass(frozen=True)
class ChatTurn:
    role: str  # "user" | "assistant"
    content: str


@dataclass(frozen=True)
class AiResult:
    text: str
    data: Any
    provider: str  # quién respondió de verdad, que puede no ser el del template (fallback)
    model: str
    finish_reason: str | None
    prompt_tokens: int | None
    output_tokens: int | None
    thinking_tokens: int | None
    cached_tokens: int | None
    total_tokens: int | None
    latency_ms: int
    attempt_count: int
    request_sha256: str
    cost_usd: float | None


class AiError(ServiceError):
    """Falla de la IA con lo necesario para registrar el `ai_request` fallido."""

    def __init__(
        self,
        detail: str,
        status_code: int = 502,
        *,
        code: str,
        request_status: str = "failed",
        http_status: int | None = None,
        attempt_count: int = 1,
        latency_ms: int = 0,
        request_sha256: str | None = None,
        provider: str | None = None,
    ) -> None:
        super().__init__(detail, status_code, code=code)
        self.request_status = request_status
        self.http_status = http_status
        self.attempt_count = attempt_count
        self.latency_ms = latency_ms
        self.request_sha256 = request_sha256
        self.provider = provider


def estimate_cost_usd(
    model: str, prompt_tokens: int | None, output_tokens: int | None, thinking_tokens: int | None
) -> float | None:
    prices = PRICES_PER_MILLION_USD.get(model)
    if prices is None or prompt_tokens is None:
        return None
    input_price, output_price = prices
    billed_output = (output_tokens or 0) + (thinking_tokens or 0)
    return round((prompt_tokens * input_price + billed_output * output_price) / 1_000_000, 6)


def request_hash(provider: str, model: str, system_instruction: str, turns: list[ChatTurn]) -> str:
    """Identifica el pedido sin guardar el prompt. Incluye el proveedor: un fallback es otro pedido."""
    payload = json.dumps(
        {
            "provider": provider,
            "model": model,
            "system": system_instruction,
            "turns": [[turn.role, turn.content] for turn in turns],
        },
        ensure_ascii=False,
        sort_keys=True,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def load_json_lenient(text: str) -> Any:
    """Tolera respuestas envueltas en un bloque de código.

    Hace falta con Groq: el gateway pide modo JSON básico (`json_object`), así que el esquema del
    template es un contrato que validamos nosotros y no una garantía del proveedor. `openai/gpt-oss-120b`
    soporta además `json_schema` estricto, pero eso exige `additionalProperties: false` en el esquema
    guardado, que hoy no lo trae (ADR-15).
    """
    try:
        return json.loads(text)
    except ValueError:
        start, end = text.find("{"), text.rfind("}")
        if start == -1 or end <= start:
            raise
        return json.loads(text[start:end + 1])
