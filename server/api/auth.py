"""Proxy de autenticación sobre Supabase Auth (ADR_14_Auth_Proxy_Transitorio).

Mantiene los contratos que hoy usa el frontend. El backend nunca guarda contraseñas: las reenvía a
GoTrue en la misma petición y no las registra.
"""
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field, field_validator

from api.deps import auth_from_token, get_gotrue
from core.auth import get_auth
from core.context import AuthContext, TenantContext
from core.db import system_tx, user_tx
from core.tenancy import get_tenant
from domain.compat import legacy_role
from integrations.gotrue import GoTrueClient, GoTrueError
from repositories import tenancy
from repositories.quota import current_plan

router = APIRouter(tags=["Auth"])

HEX_COLOR = r"^#(?:[0-9a-fA-F]{3}){1,2}$"
THEME_MODES = {"light", "dark", "system"}
LIVE_SUBSCRIPTION_DETAIL = "Cancela tu suscripción primero."


class Credentials(BaseModel):
    email: EmailStr
    password: str


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    role: str | None = None  # Se ignora a propósito (H03)
    min_score: int = Field(ge=0, le=100)
    auto_reject: bool


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


class BrandingUpdate(BaseModel):
    company_logo_url: str | None = None
    primary_color: str | None = Field(default=None, pattern=HEX_COLOR)
    accent_color: str | None = Field(default=None, pattern=HEX_COLOR)
    secondary_color: str | None = Field(default=None, pattern=HEX_COLOR)
    theme_mode: str | None = None

    @field_validator("theme_mode")
    @classmethod
    def validar_tema(cls, valor: str | None) -> str | None:
        if valor is not None and valor not in THEME_MODES:
            raise ValueError("theme_mode debe ser 'light', 'dark' o 'system'")
        return valor


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
async def register(credentials: Credentials, gotrue: GoTrueClient = Depends(get_gotrue)) -> dict[str, str]:
    """El trigger `handle_new_user` crea el perfil y el tenant personal ([[Auth_Hook_y_RPCs]])."""
    await gotrue.sign_up(credentials.email, credentials.password, {"signup_intent": "personal"})
    return {"message": "Usuario creado exitosamente"}


@router.post("/auth/login")
async def login(credentials: Credentials, gotrue: GoTrueClient = Depends(get_gotrue)) -> dict[str, Any]:
    session = await gotrue.sign_in_with_password(credentials.email, credentials.password)
    auth = await auth_from_token(session.access_token)
    subdomain = None
    tenant_id = (auth.claims.get("app_metadata") or {}).get("active_tenant_id")
    if tenant_id:
        async with user_tx(auth) as conn:
            tenant = await tenancy.tenant_summary(conn, tenant_id)
        # Los tenants personales no tienen portal propio, así que no se redirige a un subdominio
        if tenant and tenant["kind"] == "organization":
            subdomain = tenant["subdomain"]
    return {
        "access_token": session.access_token,
        "token_type": session.token_type,
        "subdomain": subdomain,
        # Claves nuevas que el frontend actual ignora
        "refresh_token": session.refresh_token,
        "expires_in": session.expires_in,
    }


@router.get("/auth/me")
async def me(tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)) -> dict[str, Any]:
    async with user_tx(auth) as conn:
        cuenta = await tenancy.account_overview(conn, tenant.tenant_id)
    if cuenta is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No se encontró la cuenta.")
    # `private.tenant_plan_id` no es ejecutable por `authenticated`: el plan se resuelve con system_tx,
    # ya con el acceso verificado por `get_tenant` ([[Integridad_Service_Role]])
    async with system_tx(auth) as conn:
        plan = await current_plan(conn, tenant.tenant_id)
        limites = await tenancy.entitlements(conn, plan)
    return {
        # Claves legacy
        "email": auth.email,
        "name": cuenta["full_name"] or "Usuario",
        "role": legacy_role(plan),
        "min_score": cuenta["min_score_threshold"],
        "auto_reject": cuenta["auto_reject_enabled"],
        "tenant_config": {
            "company_name": cuenta["company_name"],
            "subdomain": cuenta["subdomain"] if cuenta["kind"] == "organization" else None,
            "branding": {
                "company_logo_url": cuenta["logo_path"],
                "primary_color": cuenta["primary_color"],
                "accent_color": cuenta["accent_color"],
                "secondary_color": cuenta["secondary_color"],
                "theme_mode": cuenta["theme_mode"],
            },
            "ai_niche": cuenta["ai_niche"],
        },
        # Claves nuevas
        "user_id": auth.user_id,
        "tenant_id": tenant.tenant_id,
        "tenant_role": tenant.role,
        "plan": plan,
        "entitlements": limites,
    }


@router.put("/auth/me")
async def update_profile(
    data: ProfileUpdate, tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> dict[str, str]:
    """`role` se ignora: el plan manda sobre las funciones y el rol sale de la membresía (H03)."""
    async with user_tx(auth) as conn:
        await tenancy.update_profile_name(conn, data.name[:200])
        actualizadas = await tenancy.update_settings(
            conn, tenant.tenant_id, min_score_threshold=data.min_score, auto_reject_enabled=data.auto_reject
        )
    if actualizadas == 0:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tu rol en este tenant no permite cambiar la configuración.")
    return {"message": "Perfil actualizado correctamente"}


@router.patch("/auth/branding")
async def update_branding(
    data: BrandingUpdate, tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> dict[str, Any]:
    valores = data.model_dump(exclude_none=True)
    if "company_logo_url" in valores:
        # En la base se guarda la ruta dentro del bucket público, no una URL absoluta
        valores["logo_path"] = valores.pop("company_logo_url")
    if not valores:
        raise HTTPException(422, "No se enviaron campos para actualizar.")
    async with user_tx(auth) as conn:
        actualizadas = await tenancy.update_branding(conn, tenant.tenant_id, valores)
    if actualizadas == 0:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Tu rol en este tenant no permite modificar el branding.")
    return {"message": "Branding del tenant actualizado.", "updated_fields": sorted(valores)}


@router.put("/auth/change-password")
async def change_password(
    data: PasswordChange, auth: AuthContext = Depends(get_auth), gotrue: GoTrueClient = Depends(get_gotrue)
) -> dict[str, str]:
    if not auth.email:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "La cuenta no tiene email asociado.")
    try:
        await gotrue.sign_in_with_password(auth.email, data.current_password)
    except GoTrueError as exc:
        if exc.status_code == 401:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "La contraseña actual es incorrecta") from exc
        raise
    await gotrue.admin_update_user(auth.user_id, {"password": data.new_password})
    return {"message": "Contraseña actualizada exitosamente"}


@router.delete("/auth/me")
async def delete_account(
    auth: AuthContext = Depends(get_auth), gotrue: GoTrueClient = Depends(get_gotrue)
) -> dict[str, str]:
    """Borra los tenants donde es único owner (cascadas y colas) y después el usuario en Auth.

    El orden importa: primero las suscripciones terminadas (FK RESTRICT), después el tenant y recién
    entonces el usuario, porque `guard_last_owner` no deja que se vaya el último owner de un tenant vivo.
    """
    async with system_tx(auth) as conn:
        propios = await tenancy.sole_owner_tenants(conn, auth.user_id)
        if any(fila["has_live_subscription"] for fila in propios):
            raise HTTPException(status.HTTP_409_CONFLICT, LIVE_SUBSCRIPTION_DETAIL)
        await tenancy.purge_tenants(conn, [fila["tenant_id"] for fila in propios])
    await gotrue.admin_delete_user(auth.user_id)
    return {"message": "Cuenta eliminada permanentemente."}
