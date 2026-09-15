"""Contexto de seguridad de un request: usuario autenticado y tenant activo."""
from dataclasses import dataclass, field
from typing import Any

WRITER_ROLES = frozenset({"owner", "admin", "recruiter"})
ADMIN_ROLES = frozenset({"owner", "admin"})


@dataclass(frozen=True)
class AuthContext:
    """Usuario de un JWT ya verificado. `claims` es lo que se carga en `request.jwt.claims`."""

    user_id: str
    email: str | None
    claims: dict[str, Any] = field(repr=False)
    access_token: str = field(repr=False)


@dataclass(frozen=True)
class TenantContext:
    """Tenant activo validado contra una membresía activa, nunca solo contra los claims."""

    tenant_id: str
    role: str
    kind: str
    name: str
    subdomain: str

    @property
    def can_write(self) -> bool:
        return self.role in WRITER_ROLES

    @property
    def is_admin(self) -> bool:
        return self.role in ADMIN_ROLES
