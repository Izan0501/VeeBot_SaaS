"""Tenant activo del request, validado contra una membresía activa con RLS (Integridad_Service_Role)."""
from uuid import UUID

from fastapi import Depends, Header, HTTPException, status

from core.auth import get_auth
from core.context import ADMIN_ROLES, WRITER_ROLES, AuthContext, TenantContext
from core.db import user_tx

_TENANT_COLUMNS = """
select t.id::text as tenant_id, m.role::text as role, t.kind::text as kind, t.name, t.subdomain::text as subdomain
from public.tenant_memberships m
join public.tenants t on t.id = m.tenant_id
"""

_MEMBERSHIP_SQL = _TENANT_COLUMNS + """
where m.user_id = (select auth.uid())
  and m.status = 'active'
  and t.status = 'active'
  and t.id = %(tenant_id)s
"""

_DEFAULT_TENANT_SQL = _TENANT_COLUMNS + """
left join public.profiles p on p.id = m.user_id
where m.user_id = (select auth.uid())
  and m.status = 'active'
  and t.status = 'active'
order by (t.id = p.last_active_tenant_id) desc nulls last, m.created_at
limit 1
"""


async def get_tenant(
    auth: AuthContext = Depends(get_auth),
    x_tenant_id: str | None = Header(default=None),
) -> TenantContext:
    requested = x_tenant_id or (auth.claims.get("app_metadata") or {}).get("active_tenant_id")
    async with user_tx(auth) as conn:
        row = None
        if requested:
            try:
                tenant_uuid = UUID(str(requested))
            except ValueError:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, "Identificador de tenant inválido.") from None
            row = await (await conn.execute(_MEMBERSHIP_SQL, {"tenant_id": tenant_uuid})).fetchone()
            if row is None and x_tenant_id:
                raise HTTPException(status.HTTP_403_FORBIDDEN, "No perteneces a ese tenant.")
        if row is None:
            # Sin tenant pedido, o claim desactualizado (membresía revocada o tenant nuevo)
            row = await (await conn.execute(_DEFAULT_TENANT_SQL)).fetchone()
    if row is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "El usuario no pertenece a ningún tenant activo.")
    return TenantContext(**row)


def require_roles(*roles: str):
    allowed = frozenset(roles)

    async def dependency(tenant: TenantContext = Depends(get_tenant)) -> TenantContext:
        if tenant.role not in allowed:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Tu rol en este tenant no permite esta acción.")
        return tenant

    return dependency


require_writer = require_roles(*WRITER_ROLES)
require_admin = require_roles(*ADMIN_ROLES)
