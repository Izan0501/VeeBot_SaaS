"""Alta de organizaciones y branding público por subdominio (ADR_14_Auth_Proxy_Transitorio)."""
import logging
import re
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field, field_validator

from api.deps import auth_from_token, get_gotrue, get_storage
from core.db import system_tx, user_tx
from integrations.gotrue import GoTrueClient
from integrations.storage import StorageClient
from repositories import tenancy

logger = logging.getLogger("veebot.onboarding")
router = APIRouter(tags=["Onboarding"])

HEX_COLOR = r"^#(?:[0-9a-fA-F]{3}){1,2}$"
SUBDOMAIN_PATTERN = re.compile(r"^[a-z0-9](?:[a-z0-9\-]{0,61}[a-z0-9])?$")
DEFAULT_BRANDING = {
    "company_name": "",
    "primary_color": "#6366F1",
    "accent_color": "#A855F7",
    "secondary_color": "#3B82F6",
    "theme_mode": "system",
    "company_logo_url": None,
}


class BrandingConfig(BaseModel):
    company_logo_url: str | None = None
    primary_color: str = Field(default="#6366F1", pattern=HEX_COLOR)
    accent_color: str = Field(default="#A855F7", pattern=HEX_COLOR)
    secondary_color: str = Field(default="#3B82F6", pattern=HEX_COLOR)
    theme_mode: str = "system"


class TenantOnboardingRequest(BaseModel):
    company_name: str = Field(min_length=2, max_length=100)
    subdomain: str = Field(min_length=3, max_length=63)
    ai_niche: str
    branding: BrandingConfig
    admin_email: EmailStr
    admin_password: str = Field(min_length=8)
    admin_name: str = Field(min_length=2, max_length=200)

    @field_validator("subdomain")
    @classmethod
    def validar_subdominio(cls, valor: str) -> str:
        # La lista de reservados vive en la base ([[Tabla_Reserved_Subdomains]]), no duplicada aquí
        valor = valor.lower().strip()
        if not SUBDOMAIN_PATTERN.match(valor):
            raise ValueError("Subdominio inválido. Use solo letras minúsculas, números y guiones.")
        return valor


@router.post("/onboarding", status_code=status.HTTP_201_CREATED)
async def create_tenant(
    request: TenantOnboardingRequest, gotrue: GoTrueClient = Depends(get_gotrue)
) -> dict[str, Any]:
    """Usuario con `signup_intent = organization` (sin tenant personal) + RPC con sus propios claims."""
    usuario = await gotrue.admin_create_user(
        request.admin_email,
        request.admin_password,
        {"signup_intent": "organization", "full_name": request.admin_name},
    )
    try:
        sesion = await gotrue.sign_in_with_password(request.admin_email, request.admin_password)
        auth = await auth_from_token(sesion.access_token)
        async with user_tx(auth) as conn:
            tenant_id = await tenancy.create_organization(
                conn,
                name=request.company_name,
                subdomain=request.subdomain,
                ai_niche=request.ai_niche,
                primary_color=request.branding.primary_color,
                accent_color=request.branding.accent_color,
                secondary_color=request.branding.secondary_color,
            )
    except Exception:
        # Sin tenant el usuario quedaría huérfano y bloquearía el email para reintentar
        try:
            await gotrue.admin_delete_user(usuario["id"])
        except Exception:
            logger.exception("No se pudo revertir el usuario del onboarding")
        raise
    # Segundo login: el hook agrega `active_tenant_id` y `tenant_role` recién ahora
    sesion_final = await gotrue.sign_in_with_password(request.admin_email, request.admin_password)
    return {
        "tenant_id": tenant_id,
        "company_name": request.company_name,
        "subdomain": request.subdomain,
        "message": "Tenant y administrador creados exitosamente.",
        "access_token": sesion_final.access_token,
    }


@router.get("/onboarding/branding/{subdomain}")
async def public_branding(
    subdomain: str, storage: StorageClient = Depends(get_storage)
) -> dict[str, Any]:
    """Endpoint público: solo datos visuales, sin `ai_niche` ni suscripción."""
    async with system_tx() as conn:
        fila = await tenancy.branding_by_subdomain(conn, subdomain.lower().strip())
    if fila is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Tenant '{subdomain}' not found.")
    logo_path = fila.get("logo_path")
    return {
        **DEFAULT_BRANDING,
        "company_name": fila["company_name"],
        "primary_color": fila["primary_color"],
        "accent_color": fila["accent_color"],
        "secondary_color": fila["secondary_color"],
        "theme_mode": fila["theme_mode"],
        "company_logo_url": storage.public_url("tenant-assets", logo_path) if logo_path else None,
    }
