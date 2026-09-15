"""Supabase Auth y Storage contra el stack local: errores traducidos y políticas de los buckets."""
import uuid

import pytest

from core.db import system_tx
from integrations.gotrue import GoTrueError
from integrations.storage import StorageError
from tests.helpers import make_pdf, unique_email

pytestmark = pytest.mark.asyncio(loop_scope="session")


async def _delete_user_and_tenants(gotrue, user_id: str) -> None:
    async with system_tx() as conn:
        await conn.execute("delete from public.tenants where created_by = %s", (user_id,))
    await gotrue.admin_delete_user(user_id)


async def test_signup_login_y_errores(gotrue, db_pool):
    email, password = unique_email("signup"), f"Pw-{uuid.uuid4().hex}"
    data = await gotrue.sign_up(email, password, {"full_name": "Signup Test", "signup_intent": "personal"})
    user_id = (data.get("user") or data)["id"]
    try:
        assert data.get("access_token"), "GoTrue local autoconfirma emails: el signup devuelve sesión"
        session = await gotrue.sign_in_with_password(email, password)
        assert session.user["id"] == user_id and session.expires_in > 0

        with pytest.raises(GoTrueError) as wrong_password:
            await gotrue.sign_in_with_password(email, "contraseña-incorrecta")
        assert (wrong_password.value.status_code, wrong_password.value.detail) == (401, "Email o contraseña incorrectos")

        with pytest.raises(GoTrueError) as duplicated:
            await gotrue.admin_create_user(email, password, {"signup_intent": "personal"})
        assert (duplicated.value.status_code, duplicated.value.detail) == (400, "El email ya está registrado")
    finally:
        await _delete_user_and_tenants(gotrue, user_id)


async def test_admin_cambia_contrasena_y_borra_usuario(gotrue, db_pool):
    email = unique_email("admin")
    old_password, new_password = f"Pw-{uuid.uuid4().hex}", f"Pw-{uuid.uuid4().hex}"
    user = await gotrue.admin_create_user(email, old_password, {"signup_intent": "organization", "full_name": "Admin Test"})
    try:
        await gotrue.admin_update_user(user["id"], {"password": new_password})
        with pytest.raises(GoTrueError):
            await gotrue.sign_in_with_password(email, old_password)
        assert (await gotrue.sign_in_with_password(email, new_password)).user["id"] == user["id"]
    finally:
        await _delete_user_and_tenants(gotrue, user["id"])
    with pytest.raises(GoTrueError) as deleted:
        await gotrue.sign_in_with_password(email, new_password)
    assert deleted.value.status_code == 401


def _as_user(settings, user, content_type: str | None = None) -> dict[str, str]:
    headers = {
        "apikey": settings.supabase_publishable_key.get_secret_value(),
        "Authorization": f"Bearer {user.session.access_token}",
    }
    if content_type:
        headers["Content-Type"] = content_type
    return headers


async def test_cvs_escribe_el_backend_y_leen_solo_los_miembros(settings, storage, http_client, user_factory):
    owner, outsider = await user_factory(), await user_factory()
    path = f"{owner.tenant_id}/{uuid.uuid4()}/{uuid.uuid4()}.pdf"
    pdf = make_pdf("CV de prueba\nBackend Developer")
    member_url = f"{settings.storage_url}/object/authenticated/cvs/{path}"

    await storage.upload("cvs", path, pdf, "application/pdf")
    try:
        with pytest.raises(StorageError) as duplicated:
            await storage.upload("cvs", path, pdf, "application/pdf")
        assert duplicated.value.status_code == 409

        member = await http_client.get(member_url, headers=_as_user(settings, owner))
        assert member.status_code == 200 and member.content == pdf

        foreign = await http_client.get(member_url, headers=_as_user(settings, outsider))
        assert foreign.status_code in (400, 403, 404)

        direct_upload = await http_client.post(
            f"{settings.storage_url}/object/cvs/{owner.tenant_id}/{uuid.uuid4()}/directo.pdf",
            content=pdf,
            headers=_as_user(settings, owner, "application/pdf"),
        )
        assert direct_upload.status_code in (400, 403), "en cvs solo escribe el backend"

        signed_url = await storage.create_signed_url("cvs", path, expires_in=60)
        assert (await http_client.get(signed_url)).status_code == 200
    finally:
        await storage.remove("cvs", [path])
    assert (await http_client.get(member_url, headers=_as_user(settings, owner))).status_code in (400, 404)


async def test_tenant_assets_solo_admins_en_su_carpeta(settings, storage, http_client, user_factory):
    owner, outsider = await user_factory(), await user_factory()
    png = bytes.fromhex("89504e470d0a1a0a") + bytes(64)
    logo_path = f"{owner.tenant_id}/branding/logo.png"
    try:
        own = await http_client.post(
            f"{settings.storage_url}/object/tenant-assets/{logo_path}", content=png,
            headers=_as_user(settings, owner, "image/png"),
        )
        assert own.status_code == 200

        intruder = await http_client.post(
            f"{settings.storage_url}/object/tenant-assets/{owner.tenant_id}/branding/intruso.png", content=png,
            headers=_as_user(settings, outsider, "image/png"),
        )
        assert intruder.status_code in (400, 403)

        svg = await http_client.post(
            f"{settings.storage_url}/object/tenant-assets/{owner.tenant_id}/branding/logo.svg",
            content=b"<svg xmlns='http://www.w3.org/2000/svg'/>",
            headers=_as_user(settings, owner, "image/svg+xml"),
        )
        assert svg.status_code in (400, 415), "SVG no permitido en tenant-assets"

        assert (await http_client.get(storage.public_url("tenant-assets", logo_path))).status_code == 200
    finally:
        await storage.remove("tenant-assets", [logo_path])
