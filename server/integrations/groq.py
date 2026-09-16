"""Gateway de Groq (ADR-15).

Su API es compatible con OpenAI, así que no hace falta ningún SDK: se llama con el `httpx.AsyncClient`
compartido del lifespan. Misma firma que `GeminiGateway.generate`, para que `ai_router` los use igual.

Cuota gratuita medida en los headers `x-ratelimit-*`: **1.000 requests y 8.000 tokens por ventana**. El
techo de tokens es el que manda —~3 CVs por minuto— y por eso el scoring masivo se queda en Gemini
([[Planes_y_Limites]]). Modelo activo: `openai/gpt-oss-120b`.
"""
import asyncio
import time
from collections.abc import Awaitable, Callable
from typing import Any

from domain.prompts import PromptTemplate, render_prompt
from integrations.ai_base import (
    RETRYABLE_HTTP_STATUS,
    AiError,
    AiResult,
    ChatTurn,
    estimate_cost_usd,
    load_json_lenient,
    request_hash,
)

PROVIDER = "groq"
DEFAULT_API_URL = "https://api.groq.com/openai/v1"
# `content_filter` es el equivalente de las razones de bloqueo de Gemini.
BLOCKED_FINISH_REASONS = frozenset({"content_filter"})
# Si Groq pide esperar más que esto, conviene que el router pruebe con el otro proveedor.
MAX_RETRY_AFTER_SECONDS = 5.0


class GroqGateway:
    def __init__(
        self,
        http: Any,
        api_key: str | None,
        *,
        api_url: str = DEFAULT_API_URL,
        max_attempts: int = 3,
        backoff_seconds: float = 1.5,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._http = http
        self._api_key = api_key
        self._api_url = api_url.rstrip("/")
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
        if not self._api_key:
            raise AiError(
                "La IA no está configurada en el servidor.", 503, code="not_configured", provider=PROVIDER
            )
        system_instruction = render_prompt(template.system_prompt, variables)
        user_prompt = render_prompt(template.user_prompt_template or "{user_message}", variables)
        turns = [*(history or []), ChatTurn("user", user_prompt)]
        sha256 = request_hash(PROVIDER, template.model, system_instruction, turns)
        payload = self._payload(template, system_instruction, turns)

        started = self._clock()
        attempt = 0
        while True:
            attempt += 1
            try:
                response = await self._http.post(
                    f"{self._api_url}/chat/completions",
                    json=payload,
                    headers={"Authorization": f"Bearer {self._api_key}"},
                )
            except Exception as exc:  # red o timeout
                if isinstance(exc, (TimeoutError, ConnectionError)) and attempt < self._max_attempts:
                    await self._sleep(self._backoff_seconds * attempt)
                    continue
                raise self._error(exc, None, attempt, self._elapsed_ms(started), sha256) from exc

            if response.status_code < 400:
                break
            if response.status_code in RETRYABLE_HTTP_STATUS and attempt < self._max_attempts:
                await self._sleep(self._retry_delay(response, attempt))
                continue
            raise self._error(
                None, response.status_code, attempt, self._elapsed_ms(started), sha256, response=response
            )

        latency_ms = self._elapsed_ms(started)
        cuerpo = response.json()
        eleccion = (cuerpo.get("choices") or [{}])[0]
        texto = (eleccion.get("message") or {}).get("content") or ""
        finish_reason = eleccion.get("finish_reason")
        if finish_reason in BLOCKED_FINISH_REASONS:
            raise AiError(
                "La IA no pudo responder a este contenido.", 422, code="blocked", request_status="blocked",
                attempt_count=attempt, latency_ms=latency_ms, request_sha256=sha256, provider=PROVIDER,
            )

        datos = None
        if template.response_schema is not None:
            try:
                datos = load_json_lenient(texto)
            except ValueError as exc:
                raise AiError(
                    "La IA devolvió una respuesta con formato inválido.", 502, code="invalid_json",
                    attempt_count=attempt, latency_ms=latency_ms, request_sha256=sha256, provider=PROVIDER,
                ) from exc

        uso = cuerpo.get("usage") or {}
        prompt_tokens = uso.get("prompt_tokens")
        # Los gpt-oss razonan antes de responder y `completion_tokens` **incluye** esos tokens. Se separan
        # para que las columnas de `ai_requests` signifiquen lo mismo que con Gemini.
        razonamiento = (uso.get("completion_tokens_details") or {}).get("reasoning_tokens")
        output_tokens = uso.get("completion_tokens")
        if output_tokens is not None and razonamiento:
            output_tokens = max(0, output_tokens - razonamiento)
        return AiResult(
            text=texto,
            data=datos,
            provider=PROVIDER,
            model=cuerpo.get("model") or template.model,
            finish_reason=finish_reason,
            prompt_tokens=prompt_tokens,
            output_tokens=output_tokens,
            thinking_tokens=razonamiento,
            cached_tokens=None,
            total_tokens=uso.get("total_tokens"),
            latency_ms=latency_ms,
            attempt_count=attempt,
            request_sha256=sha256,
            cost_usd=estimate_cost_usd(template.model, prompt_tokens, output_tokens, razonamiento),
        )

    def _payload(
        self, template: PromptTemplate, system_instruction: str, turns: list[ChatTurn]
    ) -> dict[str, Any]:
        mensajes: list[dict[str, str]] = [{"role": "system", "content": system_instruction}]
        mensajes += [
            {"role": "assistant" if turn.role == "assistant" else "user", "content": turn.content}
            for turn in turns
        ]
        payload: dict[str, Any] = {"model": template.model, "messages": mensajes}
        if template.temperature is not None:
            payload["temperature"] = float(template.temperature)
        if template.max_output_tokens:
            payload["max_completion_tokens"] = template.max_output_tokens
        if template.response_schema is not None:
            # Llama solo soporta el modo JSON básico: el esquema lo validamos nosotros (ADR-15).
            payload["response_format"] = {"type": "json_object"}
        return payload

    def _retry_delay(self, response: Any, attempt: int) -> float:
        cabecera = response.headers.get("retry-after") if hasattr(response, "headers") else None
        try:
            if cabecera is not None:
                return min(float(cabecera), MAX_RETRY_AFTER_SECONDS)
        except (TypeError, ValueError):
            pass
        return self._backoff_seconds * attempt

    def _elapsed_ms(self, started: float) -> int:
        return max(0, int((self._clock() - started) * 1000))

    def _error(
        self,
        exc: Exception | None,
        http_status: int | None,
        attempt: int,
        latency_ms: int,
        sha256: str,
        *,
        response: Any = None,
    ) -> AiError:
        comun: dict[str, Any] = {
            "http_status": http_status, "attempt_count": attempt, "latency_ms": latency_ms,
            "request_sha256": sha256, "provider": PROVIDER,
        }
        if http_status == 429:
            return AiError(
                "La IA está saturada. Intenta de nuevo en unos minutos.", 503,
                code="rate_limited", request_status="rate_limited", **comun,
            )
        if isinstance(exc, TimeoutError):
            return AiError(
                "La IA tardó demasiado en responder.", 504, code="timeout", request_status="timeout", **comun
            )
        codigo = f"http_{http_status}" if http_status else type(exc).__name__
        return AiError("No se pudo obtener respuesta de la IA.", 502, code=codigo, **comun)
