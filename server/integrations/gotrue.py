"""Cliente mínimo de Supabase Auth (GoTrue) sobre httpx (ADR-13, ADR-14).

- Login y signup: publishable key en `apikey`.
- Admin API: secret key en `apikey` (las claves `sb_secret_` no se aceptan como `Bearer`).
Nunca registra contraseñas ni tokens.
"""
from dataclasses import dataclass, field
from typing import Any
from uuid import UUID

import httpx

from core.errors import ServiceError


class GoTrueError(ServiceError):
    """Error de Supabase Auth con un `detail` seguro para el cliente."""


@dataclass(frozen=True)
class AuthSession:
    access_token: str = field(repr=False)
    refresh_token: str = field(repr=False)
    expires_in: int
    token_type: str
    user: dict[str, Any]


_INVALID_LOGIN = (401, "Email o contraseña incorrectos")
_ALREADY_REGISTERED = (400, "El email ya está registrado")
_RATE_LIMITED = (429, "Demasiados intentos. Intenta de nuevo en unos minutos.")
_ERRORS: dict[str, tuple[int, str]] = {
    "invalid_credentials": _INVALID_LOGIN,
    "invalid_grant": _INVALID_LOGIN,
    "user_already_exists": _ALREADY_REGISTERED,
    "email_exists": _ALREADY_REGISTERED,
    "weak_password": (400, "La contraseña no cumple los requisitos mínimos."),
    "email_not_confirmed": (403, "Confirma tu email antes de iniciar sesión."),
    "user_not_found": (404, "Usuario no encontrado"),
    "over_request_rate_limit": _RATE_LIMITED,
    "over_email_send_rate_limit": _RATE_LIMITED,
}


def _error_from_response(response: httpx.Response) -> GoTrueError:
    try:
        body = response.json()
    except ValueError:
        body = {}
    code = body.get("error_code") or body.get("error") if isinstance(body, dict) else None
    if code in _ERRORS:
        status_code, detail = _ERRORS[code]
    elif response.status_code == 429:
        status_code, detail = _RATE_LIMITED
    elif response.status_code >= 500:
        status_code, detail = 502, "El servicio de autenticación devolvió un error."
    else:
        status_code, detail = 400, "No se pudo completar la operación de autenticación."
    return GoTrueError(detail, status_code, code=code)


class GoTrueClient:
    def __init__(self, http: httpx.AsyncClient, auth_url: str, publishable_key: str, secret_key: str) -> None:
        self._http = http
        self._base_url = auth_url.rstrip("/")
        self._public_headers = {"apikey": publishable_key}
        self._admin_headers = {"apikey": secret_key}

    async def sign_in_with_password(self, email: str, password: str) -> AuthSession:
        data = await self._request(
            "POST", "/token", headers=self._public_headers,
            params={"grant_type": "password"}, json={"email": email, "password": password},
        )
        return AuthSession(
            access_token=data["access_token"],
            refresh_token=data.get("refresh_token", ""),
            expires_in=int(data.get("expires_in", 3600)),
            token_type=data.get("token_type", "bearer"),
            user=data.get("user") or {},
        )

    async def sign_up(self, email: str, password: str, metadata: dict[str, Any]) -> dict[str, Any]:
        """Devuelve la sesión (con `user`) si el proyecto autoconfirma emails; si no, solo el usuario."""
        return await self._request(
            "POST", "/signup", headers=self._public_headers,
            json={"email": email, "password": password, "data": metadata},
        )

    async def admin_create_user(
        self, email: str, password: str, user_metadata: dict[str, Any], *, email_confirm: bool = True
    ) -> dict[str, Any]:
        return await self._request(
            "POST", "/admin/users", headers=self._admin_headers,
            json={"email": email, "password": password, "user_metadata": user_metadata, "email_confirm": email_confirm},
        )

    async def admin_update_user(self, user_id: str, attributes: dict[str, Any]) -> dict[str, Any]:
        return await self._request("PUT", f"/admin/users/{UUID(user_id)}", headers=self._admin_headers, json=attributes)

    async def admin_delete_user(self, user_id: str) -> None:
        await self._request("DELETE", f"/admin/users/{UUID(user_id)}", headers=self._admin_headers)

    async def _request(
        self,
        method: str,
        path: str,
        *,
        headers: dict[str, str],
        params: dict[str, str] | None = None,
        json: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        try:
            response = await self._http.request(method, f"{self._base_url}{path}", headers=headers, params=params, json=json)
        except httpx.HTTPError as exc:
            raise GoTrueError("El servicio de autenticación no está disponible.", 503, code="unavailable") from exc
        if response.status_code >= 400:
            raise _error_from_response(response)
        return response.json() if response.content else {}
