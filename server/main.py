"""Aplicación FastAPI sobre Supabase (Arquitectura_Backend).

El `lifespan` abre el pool de Postgres, un `httpx.AsyncClient` compartido (GoTrue, Storage y Lemon
Squeezy) y los clientes de IA, vectores y SMTP; así no se crea nada al importar el módulo y los tests
pueden armar la app con clientes propios.
"""
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import SecretStr

from api import ai, auth, candidates, emails, onboarding, payments, retired
from core.db import close_pool, open_pool
from core.errors import install_error_handlers
from core.settings import Settings, get_settings
from integrations.ai_router import AiRouter
from integrations.embeddings import Embedder
from integrations.gemini import GeminiGateway, create_gemini_client
from integrations.gotrue import GoTrueClient
from integrations.groq import GroqGateway
from integrations.lemon import LemonClient
from integrations.pinecone_store import PineconeStore, create_pinecone_index
from integrations.smtp import SmtpSender
from integrations.storage import StorageClient

logger = logging.getLogger("veebot.main")
logging.basicConfig(level=logging.INFO)
HTTP_TIMEOUT_SECONDS = 20.0


def _secret(valor: SecretStr | None) -> str | None:
    return valor.get_secret_value() if valor is not None else None


async def warn_if_issuer_mismatch(settings: Settings) -> str | None:
    """Compara el `iss` con el que GoTrue firma contra el que espera el backend.

    Es el fallo silencioso más caro de este stack: la red funciona, el JWKS se descarga bien y aun así
    cada request autenticado responde 401 y el onboarding 502. Pasa cuando el backend alcanza a Supabase
    por una URL distinta de la externa de GoTrue, como en Docker ([[Variables_Entorno]]).

    Solo avisa: no impide arrancar, porque el issuer puede resolverse recién al primer login.
    """
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(f"{settings.auth_url}/.well-known/openid-configuration")
        issuer = response.json().get("issuer")
    except Exception:
        logger.info("No se pudo leer el issuer de GoTrue: se omite la comprobación")
        return None
    if issuer and issuer != settings.jwt_issuer:
        logger.error(
            "GoTrue firma con iss=%s pero se espera %s: los tokens se rechazarán con 401. "
            "Definí SUPABASE_JWT_ISSUER con el primero.",
            issuer, settings.jwt_issuer,
        )
    return issuer


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    settings: Settings = app.state.settings
    await open_pool(
        settings.database_url.get_secret_value(),
        min_size=settings.db_pool_min_size,
        max_size=settings.db_pool_max_size,
    )
    indice = create_pinecone_index(_secret(settings.pinecone_api_key), settings.pinecone_index_name)
    if indice is None:
        logger.warning("Sin Pinecone configurado: el RAG usa el texto del CV")
    app.state.pinecone = PineconeStore(indice) if indice else None
    app.state.embedder = Embedder() if indice else None
    app.state.smtp = SmtpSender(settings.smtp_email, _secret(settings.smtp_password))
    async with httpx.AsyncClient(timeout=HTTP_TIMEOUT_SECONDS) as http:
        app.state.http = http
        # Un proveedor por feature, con fallback cruzado (ADR-15). Groq usa este mismo cliente HTTP.
        app.state.ai = AiRouter({
            "google": GeminiGateway(create_gemini_client(_secret(settings.gemini_api_key))),
            "groq": GroqGateway(
                http, _secret(settings.groq_api_key), api_url=settings.groq_api_url
            ),
        })
        if not (settings.gemini_api_key or settings.groq_api_key):
            logger.warning("Sin GEMINI_API_KEY ni GROQ_API_KEY: las features de IA responderán 503")
        app.state.gotrue = GoTrueClient(
            http,
            settings.auth_url,
            settings.supabase_publishable_key.get_secret_value(),
            settings.supabase_secret_key.get_secret_value(),
        )
        app.state.storage = StorageClient(
            http, settings.storage_url, settings.supabase_secret_key.get_secret_value()
        )
        app.state.lemon = LemonClient(
            http,
            api_url=settings.lemon_api_url,
            api_key=_secret(settings.lemon_api_key),
            store_id=settings.lemon_store_id,
            variant_id=settings.lemon_variant_id,
        )
        await warn_if_issuer_mismatch(settings)
        yield
    await close_pool()


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    app = FastAPI(title="VeeBot API - AI Recruiter", lifespan=lifespan)
    app.state.settings = settings

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_origin_regex=settings.cors_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    install_error_handlers(app)

    app.include_router(auth.router)
    app.include_router(onboarding.router)
    app.include_router(candidates.router)
    app.include_router(ai.router)
    app.include_router(emails.router)
    app.include_router(payments.router)
    app.include_router(retired.router)

    @app.get("/")
    def read_root() -> dict[str, str]:
        return {"status": "online", "message": "VeeBot API is running 🚀"}

    return app


app = create_app()
