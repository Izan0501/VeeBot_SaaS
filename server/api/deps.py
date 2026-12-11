"""Dependencias comunes: clientes externos del `lifespan` y contexto de un token recién emitido."""
from typing import Any

from fastapi import HTTPException, Request, status

from core.auth import InvalidTokenError, verify_access_token
from core.context import AuthContext
from integrations.gotrue import GoTrueClient
from integrations.storage import StorageClient


def get_gotrue(request: Request) -> GoTrueClient:
    return request.app.state.gotrue


def get_storage(request: Request) -> StorageClient:
    return request.app.state.storage


def get_smtp(request: Request) -> Any:
    """Emisor SMTP. Si no hay credenciales, `configured` es False y el envío queda `failed`."""
    return request.app.state.smtp


def get_lemon(request: Request) -> Any:
    return request.app.state.lemon


def get_ai(request: Request) -> Any:
    """Router de proveedores de IA (ADR-05, ADR-15).

    Elige Gemini o Groq según `prompt_templates.provider` y hace el fallback. Si no hay ninguna clave
    configurada, responde 503 al usarse.
    """
    return request.app.state.ai


def get_pinecone(request: Request) -> Any:
    """`None` si no hay `PINECONE_API_KEY`: el RAG degrada a `extracted_text`."""
    return getattr(request.app.state, "pinecone", None)


def get_embedder(request: Request) -> Any:
    return getattr(request.app.state, "embedder", None)


def get_tokenizer(request: Request) -> Any:
    """Tokenizer de MiniLM para el chunking. Se carga perezosamente: descarga el modelo la primera vez."""
    tokenizer = getattr(request.app.state, "tokenizer", None)
    if tokenizer is None:
        from integrations.embeddings import load_tokenizer

        tokenizer = load_tokenizer()
        request.app.state.tokenizer = tokenizer
    return tokenizer


async def auth_from_token(access_token: str) -> AuthContext:
    """Contexto para un token que acaba de emitir GoTrue (login y onboarding).

    Se verifica igual que el de un request entrante: nunca se confía en un token sin validar la firma.
    """
    try:
        claims = await verify_access_token(access_token)
    except InvalidTokenError as exc:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "El servicio de autenticación devolvió un token inválido.") from exc
    return AuthContext(
        user_id=claims["sub"], email=claims.get("email"), claims=claims, access_token=access_token
    )
