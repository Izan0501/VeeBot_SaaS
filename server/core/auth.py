"""Verificación de JWT de Supabase Auth con JWKS y dependencia `get_auth` (ADR-11, ADR-13).

El backend carga estos claims en `request.jwt.claims`: verificar mal un token equivale a suplantar
usuarios. Se exige firma asimétrica del JWKS del proyecto, `aud`, `iss`, `exp` y `role`.
"""
import asyncio
import time

import httpx
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from core.context import AuthContext
from core.settings import get_settings

ALLOWED_ALGORITHMS = frozenset({"ES256", "RS256"})
JWKS_TTL_SECONDS = 600.0  # Supabase recomienda no cachear el JWKS más de 10 minutos
UNKNOWN_KID_COOLDOWN_SECONDS = 30.0
CLOCK_SKEW_SECONDS = 10
REQUIRED_CLAIMS = ["exp", "iat", "sub", "aud", "iss", "role"]


class InvalidTokenError(Exception):
    """El token no es un JWT válido de Supabase Auth para este proyecto."""


class JWKSCache:
    """Claves públicas del JWKS por `kid`. Un `kid` desconocido refresca como mucho cada 30 s."""

    def __init__(self, url: str, *, ttl: float = JWKS_TTL_SECONDS, cooldown: float = UNKNOWN_KID_COOLDOWN_SECONDS) -> None:
        self._url = url
        self._ttl = ttl
        self._cooldown = cooldown
        self._keys: dict[str, jwt.PyJWK] = {}
        self._fetched_at = float("-inf")
        self._lock = asyncio.Lock()

    async def get_key(self, kid: str) -> jwt.PyJWK | None:
        if self._needs_refresh(kid):
            async with self._lock:
                if self._needs_refresh(kid):
                    await self._refresh()
        return self._keys.get(kid)

    def _needs_refresh(self, kid: str) -> bool:
        age = time.monotonic() - self._fetched_at
        return age > self._ttl or (kid not in self._keys and age > self._cooldown)

    async def _refresh(self) -> None:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(self._url)
            response.raise_for_status()
        keys = {}
        for jwk in response.json().get("keys", []):
            if jwk.get("kid") and jwk.get("alg") in ALLOWED_ALGORITHMS:
                keys[jwk["kid"]] = jwt.PyJWK(jwk)
        self._keys = keys
        self._fetched_at = time.monotonic()


_jwks_cache: JWKSCache | None = None


def get_jwks_cache() -> JWKSCache:
    global _jwks_cache
    if _jwks_cache is None:
        _jwks_cache = JWKSCache(get_settings().jwks_url)
    return _jwks_cache


async def verify_access_token(token: str) -> dict:
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise InvalidTokenError("token mal formado") from exc
    if header.get("alg") not in ALLOWED_ALGORITHMS or not header.get("kid"):
        raise InvalidTokenError("algoritmo o kid no permitidos")

    key = await get_jwks_cache().get_key(header["kid"])
    if key is None:
        raise InvalidTokenError("kid desconocido")
    try:
        claims = jwt.decode(
            token,
            key.key,
            algorithms=[key.algorithm_name],
            audience="authenticated",
            issuer=get_settings().jwt_issuer,
            leeway=CLOCK_SKEW_SECONDS,
            options={"require": REQUIRED_CLAIMS},
        )
    except jwt.PyJWTError as exc:
        raise InvalidTokenError(str(exc)) from exc
    if claims.get("role") != "authenticated":
        raise InvalidTokenError("rol distinto de authenticated")
    return claims


_bearer = HTTPBearer(auto_error=False)


def _unauthorized() -> HTTPException:
    return HTTPException(
        status.HTTP_401_UNAUTHORIZED,
        "No se pudieron validar las credenciales",
        headers={"WWW-Authenticate": "Bearer"},
    )


async def get_auth(credentials: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> AuthContext:
    if credentials is None:
        raise _unauthorized()
    try:
        claims = await verify_access_token(credentials.credentials)
    except InvalidTokenError:
        raise _unauthorized() from None
    except httpx.HTTPError:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "El servicio de autenticación no está disponible.") from None
    return AuthContext(
        user_id=claims["sub"],
        email=claims.get("email"),
        claims=claims,
        access_token=credentials.credentials,
    )
