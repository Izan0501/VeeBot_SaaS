"""Gateway de Gemini (ADR-05, ADR-15).

Toma modelo, temperatura, tokens y esquema de `platform.prompt_templates`, reintenta ante errores
transitorios y devuelve tokens, latencia y motivo de fin para registrar `ai_requests`. No escribe en la
base: eso lo hace el flujo que lo llama.

Lo común con el gateway de Groq vive en `ai_base`; acá queda solo lo propio del SDK de Google. Los
nombres `GeminiResult` y `GeminiError` se re-exportan como alias de los neutrales.
"""
import asyncio
import time
from collections.abc import Awaitable, Callable
from typing import Any

from google.genai import types

from domain.prompts import PromptTemplate, render_prompt
from integrations.ai_base import (
    PRICES_PER_MILLION_USD,
    RETRYABLE_HTTP_STATUS,
    AiError,
    AiResult,
    ChatTurn,
    estimate_cost_usd,
    load_json_lenient,
    request_hash,
)

PROVIDER = "google"
BLOCKED_FINISH_REASONS = frozenset({"SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION"})
_SCHEMA_FIELD = (
    "response_json_schema" if "response_json_schema" in types.GenerateContentConfig.model_fields else "response_schema"
)

# Compatibilidad: el resto del backend ya usa los nombres neutrales, pero estos siguen importándose.
GeminiResult = AiResult
GeminiError = AiError

__all__ = [
    "PRICES_PER_MILLION_USD", "ChatTurn", "GeminiError", "GeminiGateway", "GeminiResult",
    "create_gemini_client", "estimate_cost_usd",
]


def create_gemini_client(api_key: str | None) -> Any:
    if not api_key:
        return None
    from google import genai

    return genai.Client(api_key=api_key)


class GeminiGateway:
    def __init__(
        self,
        client: Any,
        *,
        max_attempts: int = 3,
        backoff_seconds: float = 1.5,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._client = client
        self._max_attempts = max_attempts
        self._backoff_seconds = backoff_seconds
        self._sleep = sleep
        self._clock = clock

    async def generate(
        self,
        template: PromptTemplate,
        variables: dict[str, Any],
        history: list[ChatTurn] | None = None,
    ) -> AiResult:
        if self._client is None:
            raise AiError(
                "La IA no está configurada en el servidor.", 503, code="not_configured", provider=PROVIDER
            )
        system_instruction = render_prompt(template.system_prompt, variables)
        user_prompt = render_prompt(template.user_prompt_template or "{user_message}", variables)
        turns = [*(history or []), ChatTurn("user", user_prompt)]
        request_sha256 = request_hash(PROVIDER, template.model, system_instruction, turns)
        contents = [
            types.Content(role="model" if turn.role == "assistant" else "user", parts=[types.Part(text=turn.content)])
            for turn in turns
        ]
        config = _generation_config(template, system_instruction)

        started = self._clock()
        attempt = 0
        while True:
            attempt += 1
            try:
                response = await self._client.aio.models.generate_content(
                    model=template.model, contents=contents, config=config
                )
                break
            except Exception as exc:  # errores de la API de Google o de red
                http_status = _http_status(exc)
                transient = http_status in RETRYABLE_HTTP_STATUS or isinstance(exc, (TimeoutError, ConnectionError))
                if transient and attempt < self._max_attempts:
                    await self._sleep(self._backoff_seconds * attempt)
                    continue
                raise _to_ai_error(exc, http_status, attempt, self._elapsed_ms(started), request_sha256) from exc

        latency_ms = self._elapsed_ms(started)
        text = response.text or ""
        finish_reason = _finish_reason(response)
        if finish_reason in BLOCKED_FINISH_REASONS or (not text and _prompt_blocked(response)):
            raise AiError(
                "La IA no pudo responder a este contenido.", 422, code="blocked", request_status="blocked",
                attempt_count=attempt, latency_ms=latency_ms, request_sha256=request_sha256, provider=PROVIDER,
            )
        data = None
        if template.response_schema is not None:
            try:
                data = load_json_lenient(text)
            except ValueError as exc:
                raise AiError(
                    "La IA devolvió una respuesta con formato inválido.", 502, code="invalid_json",
                    attempt_count=attempt, latency_ms=latency_ms, request_sha256=request_sha256, provider=PROVIDER,
                ) from exc

        usage = response.usage_metadata
        prompt_tokens = getattr(usage, "prompt_token_count", None)
        output_tokens = getattr(usage, "candidates_token_count", None)
        thinking_tokens = getattr(usage, "thoughts_token_count", None)
        return AiResult(
            text=text,
            data=data,
            provider=PROVIDER,
            model=template.model,
            finish_reason=finish_reason,
            prompt_tokens=prompt_tokens,
            output_tokens=output_tokens,
            thinking_tokens=thinking_tokens,
            cached_tokens=getattr(usage, "cached_content_token_count", None),
            total_tokens=getattr(usage, "total_token_count", None),
            latency_ms=latency_ms,
            attempt_count=attempt,
            request_sha256=request_sha256,
            cost_usd=estimate_cost_usd(template.model, prompt_tokens, output_tokens, thinking_tokens),
        )

    def _elapsed_ms(self, started: float) -> int:
        return max(0, int((self._clock() - started) * 1000))


def _generation_config(template: PromptTemplate, system_instruction: str) -> types.GenerateContentConfig:
    options: dict[str, Any] = {"system_instruction": system_instruction}
    if template.temperature is not None:
        options["temperature"] = float(template.temperature)
    if template.max_output_tokens:
        options["max_output_tokens"] = template.max_output_tokens
    if template.response_schema is not None:
        options["response_mime_type"] = "application/json"
        options[_SCHEMA_FIELD] = template.response_schema
    return types.GenerateContentConfig(**options)


def _http_status(exc: Exception) -> int | None:
    for attribute in ("code", "status_code"):
        value = getattr(exc, attribute, None)
        if isinstance(value, int):
            return value
    return None


def _finish_reason(response: Any) -> str | None:
    candidates = getattr(response, "candidates", None) or []
    if not candidates:
        return None
    reason = getattr(candidates[0], "finish_reason", None)
    if reason is None:
        return None
    return getattr(reason, "name", None) or str(reason)


def _prompt_blocked(response: Any) -> bool:
    feedback = getattr(response, "prompt_feedback", None)
    return getattr(feedback, "block_reason", None) is not None


def _to_ai_error(
    exc: Exception, http_status: int | None, attempt: int, latency_ms: int, request_sha256: str
) -> AiError:
    common: dict[str, Any] = {
        "http_status": http_status, "attempt_count": attempt, "latency_ms": latency_ms,
        "request_sha256": request_sha256, "provider": PROVIDER,
    }
    if http_status == 429:
        return AiError(
            "La IA está saturada. Intenta de nuevo en unos minutos.", 503,
            code="rate_limited", request_status="rate_limited", **common,
        )
    if isinstance(exc, TimeoutError):
        return AiError("La IA tardó demasiado en responder.", 504, code="timeout", request_status="timeout", **common)
    return AiError("No se pudo obtener respuesta de la IA.", 502, code=type(exc).__name__, **common)
