"""Configuración del backend: variables de entorno y `.env` de la raíz del repo.

Los nombres están en memory/01-Proyecto/Variables_Entorno.md. Nunca se loguean valores.
"""
from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT_ENV_FILE, env_file_encoding="utf-8", extra="ignore")

    # Supabase (ADR-11, ADR-13)
    supabase_url: str
    supabase_publishable_key: SecretStr
    supabase_secret_key: SecretStr
    database_url: SecretStr
    supabase_jwks_url: str | None = None
    supabase_jwt_issuer: str | None = None
    db_pool_min_size: int = 1
    # Cada handler de cola abre varias transacciones cortas por mensaje y los workers corren 4 colas
    # en paralelo: con 10 el pool se saturaba y `PoolTimeout` dejaba las colas sin consumidor.
    db_pool_max_size: int = 20

    # IA y vectores
    gemini_api_key: SecretStr | None = None
    # Groq es opcional (ADR-15): sin clave, el router manda todo a Gemini por fallback.
    groq_api_key: SecretStr | None = None
    groq_api_url: str = "https://api.groq.com/openai/v1"
    pinecone_api_key: SecretStr | None = None
    pinecone_index_name: str | None = None

    # Pagos (Lemon Squeezy)
    lemon_api_key: SecretStr | None = None
    lemon_store_id: str | None = None
    lemon_variant_id: str | None = None
    lemon_webhook_secret: SecretStr | None = None
    lemon_api_url: str = "https://api.lemonsqueezy.com/v1"

    # Email (SMTP hasta feature/email-provider)
    smtp_email: str | None = None
    smtp_password: SecretStr | None = None

    # CORS: frontend en desarrollo, incluidos los subdominios de tenant
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000"]
    cors_origin_regex: str = r"http://[a-z0-9\-]+\.localhost:5173"

    @property
    def auth_url(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/auth/v1"

    @property
    def storage_url(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/storage/v1"

    @property
    def jwks_url(self) -> str:
        return self.supabase_jwks_url or f"{self.auth_url}/.well-known/jwks.json"

    @property
    def jwt_issuer(self) -> str:
        return self.supabase_jwt_issuer or self.auth_url


@lru_cache
def get_settings() -> Settings:
    return Settings()
