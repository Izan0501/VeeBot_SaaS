"""Registro de cada llamada a la IA en `ai_requests`: proveedor, tokens, latencia, costo y errores."""
from typing import Any

from psycopg import AsyncConnection

from domain.prompts import PromptTemplate
from integrations.ai_base import AiError, AiResult

MAX_ERROR_MESSAGE_CHARS = 500

_INSERT_SQL = """
insert into public.ai_requests (
  tenant_id, user_id, feature, prompt_template_id, provider, model, candidate_id, conversation_id, status,
  attempt_count, http_status, error_code, error_message, finish_reason,
  prompt_tokens, output_tokens, thinking_tokens, cached_tokens, total_tokens,
  latency_ms, cost_usd, request_sha256
) values (
  %(tenant_id)s::uuid, %(user_id)s::uuid, %(feature)s::public.ai_feature, %(prompt_template_id)s::uuid,
  %(provider)s, %(model)s,
  %(candidate_id)s::uuid, %(conversation_id)s::uuid, %(status)s::public.ai_request_status,
  %(attempt_count)s, %(http_status)s, %(error_code)s, %(error_message)s, %(finish_reason)s,
  %(prompt_tokens)s, %(output_tokens)s, %(thinking_tokens)s, %(cached_tokens)s, %(total_tokens)s,
  %(latency_ms)s, %(cost_usd)s, %(request_sha256)s
)
returning id::text as id
"""


async def _insert(conn: AsyncConnection, values: dict[str, Any]) -> str:
    row = await (await conn.execute(_INSERT_SQL, values)).fetchone()
    return row["id"]


async def log_success(
    conn: AsyncConnection,
    *,
    tenant_id: str,
    template: PromptTemplate,
    result: AiResult,
    user_id: str | None = None,
    candidate_id: str | None = None,
    conversation_id: str | None = None,
) -> str:
    """`provider` y `model` salen del resultado: con fallback puede no ser el del template (ADR-15)."""
    return await _insert(conn, {
        "tenant_id": tenant_id, "user_id": user_id, "feature": template.feature, "prompt_template_id": template.id,
        "provider": result.provider, "model": result.model,
        "candidate_id": candidate_id, "conversation_id": conversation_id, "status": "succeeded",
        "attempt_count": result.attempt_count, "http_status": None, "error_code": None, "error_message": None,
        "finish_reason": result.finish_reason, "prompt_tokens": result.prompt_tokens, "output_tokens": result.output_tokens,
        "thinking_tokens": result.thinking_tokens, "cached_tokens": result.cached_tokens,
        "total_tokens": result.total_tokens, "latency_ms": result.latency_ms, "cost_usd": result.cost_usd,
        "request_sha256": result.request_sha256,
    })


async def log_failure(
    conn: AsyncConnection,
    *,
    tenant_id: str,
    template: PromptTemplate,
    error: AiError,
    user_id: str | None = None,
    candidate_id: str | None = None,
    conversation_id: str | None = None,
) -> str:
    """Se llama en una transacción aparte: la del flujo puede haberse revertido."""
    return await _insert(conn, {
        "tenant_id": tenant_id, "user_id": user_id, "feature": template.feature, "prompt_template_id": template.id,
        "provider": error.provider or template.provider, "model": template.model,
        "candidate_id": candidate_id, "conversation_id": conversation_id,
        "status": error.request_status, "attempt_count": error.attempt_count, "http_status": error.http_status,
        "error_code": error.code, "error_message": error.detail[:MAX_ERROR_MESSAGE_CHARS], "finish_reason": None,
        "prompt_tokens": None, "output_tokens": None, "thinking_tokens": None, "cached_tokens": None,
        "total_tokens": None, "latency_ms": error.latency_ms, "cost_usd": None, "request_sha256": error.request_sha256,
    })
