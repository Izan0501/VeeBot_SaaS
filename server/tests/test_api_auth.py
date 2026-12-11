"""Proxy de auth y onboarding: formas legacy, permisos y endpoints retirados (Contrato_API_Compat)."""
import uuid

import pytest

from core.db import system_tx
from tests.conftest import cleanup_users
from tests.helpers import bearer, unique_email

pytestmark = pytest.mark.asyncio(loop_scope="session")

RETIRADOS = [
    ("post", "/chats/save"),
    ("post", "/twins/00000000-0000-4000-8000-000000000001/memory/save"),
    ("post", "/simulate/chat"),
    ("patch", "/candidates/00000000-0000-4000-8000-000000000001/analysis"),
    ("post", "/auth/verify-email"),
    ("post", "/auth/reset-password-direct"),
]


async def test_register_y_login_devuelven_la_forma_legacy(api_client, gotrue, storage):
    email, password = unique_email("api-register"), f"Pw-{uuid.uuid4().hex}"
    creado = await api_client.post("/auth/register", json={"email": email, "password": password})
    assert creado.status_code == 201 and creado.json() == {"message": "Usuario creado exitosamente"}

    sesion = await api_client.post("/auth/login", json={"email": email, "password": password})
    cuerpo = sesion.json()
    assert sesion.status_code == 200 and cuerpo["token_type"] == "bearer"
    assert cuerpo["subdomain"] is None, "un tenant personal no tiene portal propio"

    repetido = await api_client.post("/auth/register", json={"email": email, "password": password})
    assert repetido.status_code == 400 and repetido.json()["detail"] == "El email ya está registrado"

    fallido = await api_client.post("/auth/login", json={"email": email, "password": "otra-clave"})
    assert fallido.status_code == 401 and fallido.json()["detail"] == "Email o contraseña incorrectos"

    perfil = await api_client.get("/auth/me", headers={"Authorization": f"Bearer {cuerpo['access_token']}"})
    async with system_tx() as conn:
        fila = await (await conn.execute(
            "select id::text as id from auth.users where email = %s", (email,)
        )).fetchone()
    await cleanup_users([fila["id"]], gotrue, storage)
    assert perfil.status_code == 200 and perfil.json()["email"] == email


async def test_me_arma_el_contrato_legacy(api_client, user_factory):
    user = await user_factory(full_name="Ana Test")
    respuesta = await api_client.get("/auth/me", headers=bearer(user))
    cuerpo = respuesta.json()
    assert respuesta.status_code == 200
    assert set(cuerpo) >= {"email", "name", "role", "min_score", "auto_reject", "tenant_config"}
    assert (cuerpo["name"], cuerpo["role"], cuerpo["min_score"], cuerpo["auto_reject"]) == ("Ana Test", "Free", 70, False)
    assert cuerpo["tenant_config"]["subdomain"] is None
    assert set(cuerpo["tenant_config"]["branding"]) == {
        "company_logo_url", "primary_color", "accent_color", "secondary_color", "theme_mode"
    }
    assert (cuerpo["plan"], cuerpo["tenant_role"], cuerpo["tenant_id"]) == ("starter", "owner", user.tenant_id)
    assert cuerpo["entitlements"]["twin_messages"] == 3


async def test_sin_token_y_endpoints_retirados(api_client, user_factory):
    user = await user_factory()
    assert (await api_client.get("/auth/me")).status_code == 401
    assert (await api_client.get("/auth/me", headers={"Authorization": "Bearer no-es-un-jwt"})).status_code == 401
    for metodo, ruta in RETIRADOS:
        respuesta = await getattr(api_client, metodo)(ruta, headers=bearer(user), json={})
        assert respuesta.status_code == 410, ruta
        assert respuesta.json()["detail"].startswith("Endpoint retirado:")


async def test_actualizar_perfil_ignora_el_rol_y_guarda_settings(api_client, user_factory):
    user = await user_factory()
    respuesta = await api_client.put(
        "/auth/me", headers=bearer(user),
        json={"name": "Nombre Nuevo", "role": "Premium", "min_score": 55, "auto_reject": True},
    )
    assert respuesta.status_code == 200
    perfil = (await api_client.get("/auth/me", headers=bearer(user))).json()
    assert (perfil["name"], perfil["min_score"], perfil["auto_reject"]) == ("Nombre Nuevo", 55, True)
    assert perfil["role"] == "Free", "el rol legacy sale del plan, no del body (H03)"


async def test_branding_valida_y_persiste(api_client, user_factory):
    user = await user_factory()
    vacio = await api_client.patch("/auth/branding", headers=bearer(user), json={})
    assert vacio.status_code == 422

    invalido = await api_client.patch("/auth/branding", headers=bearer(user), json={"primary_color": "rojo"})
    assert invalido.status_code == 422

    ok = await api_client.patch(
        "/auth/branding", headers=bearer(user), json={"primary_color": "#112233", "theme_mode": "dark"}
    )
    assert ok.status_code == 200 and ok.json()["updated_fields"] == ["primary_color", "theme_mode"]
    branding = (await api_client.get("/auth/me", headers=bearer(user))).json()["tenant_config"]["branding"]
    assert (branding["primary_color"], branding["theme_mode"]) == ("#112233", "dark")


async def test_viewer_no_cambia_la_configuracion(api_client, user_factory):
    owner, viewer = await user_factory(), await user_factory()
    async with system_tx() as conn:
        await conn.execute(
            "insert into public.tenant_memberships (tenant_id, user_id, role, status, joined_at) "
            "values (%s::uuid, %s::uuid, 'viewer', 'active', now())",
            (owner.tenant_id, viewer.id),
        )
    cabeceras = {**bearer(viewer), "X-Tenant-Id": owner.tenant_id}
    respuesta = await api_client.put(
        "/auth/me", headers=cabeceras, json={"name": "Viewer", "role": "Free", "min_score": 10, "auto_reject": False}
    )
    assert respuesta.status_code == 403
    branding = await api_client.patch("/auth/branding", headers=cabeceras, json={"primary_color": "#000000"})
    assert branding.status_code == 403


async def test_cambio_de_contrasena(api_client, gotrue, user_factory):
    user = await user_factory()
    nueva = f"Pw-{uuid.uuid4().hex}"
    incorrecta = await api_client.put(
        "/auth/change-password", headers=bearer(user),
        json={"current_password": "no-es-la-actual", "new_password": nueva},
    )
    assert incorrecta.status_code == 400 and incorrecta.json()["detail"] == "La contraseña actual es incorrecta"

    ok = await api_client.put(
        "/auth/change-password", headers=bearer(user),
        json={"current_password": user.password, "new_password": nueva},
    )
    assert ok.status_code == 200
    login = await api_client.post("/auth/login", json={"email": user.email, "password": nueva})
    assert login.status_code == 200


async def test_borrar_cuenta_elimina_el_tenant(api_client, gotrue, user_factory):
    user = await user_factory()
    respuesta = await api_client.delete("/auth/me", headers=bearer(user))
    assert respuesta.status_code == 200 and respuesta.json()["message"] == "Cuenta eliminada permanentemente."
    async with system_tx() as conn:
        tenant = await (await conn.execute(
            "select id from public.tenants where id = %s::uuid", (user.tenant_id,)
        )).fetchone()
    assert tenant is None
    assert (await api_client.post("/auth/login", json={"email": user.email, "password": user.password})).status_code == 401


async def test_borrar_cuenta_con_suscripciones(api_client, user_factory):
    viva, terminada = await user_factory(), await user_factory()
    async with system_tx() as conn:
        for usuario, estado in ((viva, "active"), (terminada, "expired")):
            await conn.execute(
                "insert into public.subscriptions (tenant_id, plan_id, provider, status) "
                "values (%s::uuid, 'agency', 'manual', %s::public.subscription_status)",
                (usuario.tenant_id, estado),
            )

    bloqueado = await api_client.delete("/auth/me", headers=bearer(viva))
    assert bloqueado.status_code == 409 and bloqueado.json()["detail"] == "Cancela tu suscripción primero."

    # Regresión: con una suscripción terminada el borrado fallaba por la FK RESTRICT de subscriptions
    permitido = await api_client.delete("/auth/me", headers=bearer(terminada))
    assert permitido.status_code == 200
    async with system_tx() as conn:
        vivos = await (await conn.execute(
            "select id::text as id from public.tenants where id = any(%s::uuid[])",
            ([viva.tenant_id, terminada.tenant_id],),
        )).fetchall()
        usuarios = await (await conn.execute(
            "select count(*) as n from auth.users where id = any(%s::uuid[])", ([viva.id, terminada.id],)
        )).fetchone()
    assert [fila["id"] for fila in vivos] == [viva.tenant_id], "solo sobrevive el tenant con suscripción viva"
    assert usuarios["n"] == 1, "el usuario con suscripción viva sigue existiendo"


async def test_onboarding_crea_organizacion_con_claims(api_client, gotrue, storage):
    email, password = unique_email("api-onboarding"), f"Pw-{uuid.uuid4().hex}"
    subdominio = f"acme-{uuid.uuid4().hex[:8]}"
    payload = {
        "company_name": "Acme Talent", "subdomain": subdominio, "ai_niche": "Tecnología",
        "branding": {"primary_color": "#123456", "accent_color": "#654321", "secondary_color": "#222222"},
        "admin_email": email, "admin_password": password, "admin_name": "Admin Acme",
    }
    creado = await api_client.post("/onboarding", json=payload)
    cuerpo = creado.json()
    assert creado.status_code == 201
    assert (cuerpo["company_name"], cuerpo["subdomain"]) == ("Acme Talent", subdominio)

    cabeceras = {"Authorization": f"Bearer {cuerpo['access_token']}"}
    perfil = (await api_client.get("/auth/me", headers=cabeceras)).json()
    assert perfil["tenant_config"]["subdomain"] == subdominio, "el segundo login trae los claims de la organización"
    assert perfil["tenant_role"] == "owner"

    login = await api_client.post("/auth/login", json={"email": email, "password": password})
    assert login.json()["subdomain"] == subdominio

    branding = await api_client.get(f"/onboarding/branding/{subdominio}")
    assert branding.status_code == 200
    assert branding.json() == {
        "company_name": "Acme Talent", "primary_color": "#123456", "accent_color": "#654321",
        "secondary_color": "#222222", "theme_mode": "system", "company_logo_url": None,
    }
    assert (await api_client.get("/onboarding/branding/no-existe-este-subdominio")).status_code == 404

    async with system_tx() as conn:
        fila = await (await conn.execute("select id::text as id from auth.users where email = %s", (email,))).fetchone()
    await cleanup_users([fila["id"]], gotrue, storage)


async def test_onboarding_rechaza_subdominio_reservado_sin_dejar_usuario(api_client, gotrue):
    email = unique_email("api-reservado")
    payload = {
        "company_name": "Reservada", "subdomain": "admin", "ai_niche": "Tecnología",
        "branding": {}, "admin_email": email, "admin_password": f"Pw-{uuid.uuid4().hex}", "admin_name": "Admin",
    }
    respuesta = await api_client.post("/onboarding", json=payload)
    assert respuesta.status_code == 400
    async with system_tx() as conn:
        fila = await (await conn.execute("select id from auth.users where email = %s", (email,))).fetchone()
    assert fila is None, "si falla la RPC, el usuario creado se borra"


async def test_el_issuer_de_gotrue_coincide_con_la_configuracion(settings, http_client):
    """Si no coinciden, todo lo autenticado responde 401 aunque la red funcione ([[Variables_Entorno]])."""
    from main import warn_if_issuer_mismatch

    respuesta = await http_client.get(f"{settings.auth_url}/.well-known/openid-configuration")
    assert respuesta.status_code == 200
    assert respuesta.json()["issuer"] == settings.jwt_issuer, (
        "GoTrue firma con otro `iss`: definí SUPABASE_JWT_ISSUER con el valor que publica GoTrue"
    )
    # La comprobación del arranque ve lo mismo y no lanza excepciones
    assert await warn_if_issuer_mismatch(settings) == settings.jwt_issuer
