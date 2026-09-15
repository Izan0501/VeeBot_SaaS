"""Verificación de JWT: firma asimétrica, claims obligatorios, caché del JWKS y dependencia get_auth."""
import base64
import json
import time
from types import SimpleNamespace

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends, FastAPI

from core import auth as auth_module
from core.auth import InvalidTokenError, JWKSCache, get_auth, verify_access_token

pytestmark = pytest.mark.asyncio(loop_scope="session")

ISSUER = "http://auth.test/auth/v1"
KID = "kid-de-test"
SUBJECT = "0b5c7a52-3e0f-4d0e-9a4a-3f7c1b2d9e11"


class StaticJWKS(JWKSCache):
    def __init__(self, jwks: dict) -> None:
        super().__init__("http://jwks.invalid")
        self.jwks = jwks
        self.fetches = 0

    async def _refresh(self) -> None:
        self.fetches += 1
        self._keys = {key["kid"]: jwt.PyJWK(key) for key in self.jwks["keys"]}
        self._fetched_at = time.monotonic()


@pytest.fixture
def signing_key(monkeypatch):
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_jwk = jwt.algorithms.ECAlgorithm.to_jwk(private_key.public_key(), as_dict=True)
    public_jwk.update({"kid": KID, "alg": "ES256", "use": "sig"})
    cache = StaticJWKS({"keys": [public_jwk]})
    monkeypatch.setattr(auth_module, "_jwks_cache", cache)
    monkeypatch.setattr(auth_module, "get_settings", lambda: SimpleNamespace(jwt_issuer=ISSUER, jwks_url="http://jwks.invalid"))
    return SimpleNamespace(private_key=private_key, cache=cache)


def make_token(private_key, *, kid: str = KID, algorithm: str = "ES256", **overrides) -> str:
    now = int(time.time())
    claims = {
        "sub": SUBJECT, "aud": "authenticated", "iss": ISSUER, "role": "authenticated",
        "iat": now, "exp": now + 3600, "email": "persona@veebot.test",
    }
    claims.update(overrides)
    return jwt.encode({k: v for k, v in claims.items() if v is not None}, private_key, algorithm=algorithm, headers={"kid": kid})


async def test_token_valido(signing_key):
    claims = await verify_access_token(make_token(signing_key.private_key))
    assert claims["sub"] == SUBJECT and claims["role"] == "authenticated"


@pytest.mark.parametrize(
    "overrides",
    [
        {"exp": int(time.time()) - 120, "iat": int(time.time()) - 4000},
        {"aud": "anon"},
        {"iss": "http://otro-proyecto/auth/v1"},
        {"role": "anon"},
        {"role": None},
        {"sub": None},
    ],
    ids=["vencido", "aud", "iss", "role", "sin-role", "sin-sub"],
)
async def test_claims_invalidos(signing_key, overrides):
    with pytest.raises(InvalidTokenError):
        await verify_access_token(make_token(signing_key.private_key, **overrides))


async def test_firma_o_payload_alterados(signing_key):
    header, payload, signature = make_token(signing_key.private_key).split(".")
    with pytest.raises(InvalidTokenError):
        await verify_access_token(f"{header}.{payload}.{signature[:-4]}AAAA")

    claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    claims["sub"] = "11111111-1111-4111-8111-111111111111"
    forged = base64.urlsafe_b64encode(json.dumps(claims).encode()).rstrip(b"=").decode()
    with pytest.raises(InvalidTokenError):
        await verify_access_token(f"{header}.{forged}.{signature}")


async def test_clave_ajena_hs256_y_none(signing_key):
    other_key = ec.generate_private_key(ec.SECP256R1())
    with pytest.raises(InvalidTokenError):
        await verify_access_token(make_token(other_key))

    base_claims = {"sub": SUBJECT, "aud": "authenticated", "iss": ISSUER, "role": "authenticated", "iat": 1, "exp": 9_999_999_999}
    hs256 = jwt.encode(base_claims, "secreto-compartido-de-al-menos-32-caracteres", algorithm="HS256", headers={"kid": KID})
    with pytest.raises(InvalidTokenError):
        await verify_access_token(hs256)
    unsigned = jwt.encode(base_claims, None, algorithm="none", headers={"kid": KID})
    with pytest.raises(InvalidTokenError):
        await verify_access_token(unsigned)


async def test_kid_desconocido_respeta_el_cooldown(signing_key):
    token = make_token(signing_key.private_key, kid="kid-inexistente")
    for _ in range(3):
        with pytest.raises(InvalidTokenError):
            await verify_access_token(token)
    assert signing_key.cache.fetches == 1


async def test_token_real_de_gotrue(user_factory, settings):
    user = await user_factory()
    claims = user.auth.claims
    assert claims["sub"] == user.id
    assert claims["iss"] == settings.jwt_issuer
    assert claims["app_metadata"]["tenant_role"] == "owner"
    assert user.tenant_id


def _whoami_app() -> FastAPI:
    app = FastAPI()

    @app.get("/whoami")
    async def whoami(auth=Depends(get_auth)):
        return {"user_id": auth.user_id}

    return app


async def test_get_auth_por_http(user_factory):
    user = await user_factory()
    transport = httpx.ASGITransport(app=_whoami_app())
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        missing = await client.get("/whoami")
        null_token = await client.get("/whoami", headers={"Authorization": "Bearer null"})
        ok = await client.get("/whoami", headers={"Authorization": f"Bearer {user.session.access_token}"})
    assert missing.status_code == 401
    assert missing.json() == {"detail": "No se pudieron validar las credenciales"}
    assert null_token.status_code == 401
    assert ok.status_code == 200 and ok.json() == {"user_id": user.id}
