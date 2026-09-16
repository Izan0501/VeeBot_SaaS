"""Plantillas, envío de emails y worker del outbox: escape, etapas y cuotas (Flujo_Emails)."""
import pytest

from core.db import system_tx
from integrations.smtp import SmtpError
from repositories import queues
from tests.helpers import bearer, make_pdf
from workers.email_outbox import EmailOutboxHandler
from workers.runner import drain_once

pytestmark = pytest.mark.asyncio(loop_scope="session")

CV_TEXTO = (
    "Ana Perez\nana.perez@example.com\nBackend Developer con 6 anios en Python y FastAPI.\n"
    "Lidero la migracion a Kubernetes y el diseno de APIs REST.\n" * 3
)
CV_SIN_EMAIL = "Marcos Ruiz\nDevOps con 5 anios en Kubernetes, Terraform y AWS.\nSin datos de contacto.\n" * 3


async def _plan_agency(tenant_id: str) -> None:
    async with system_tx() as conn:
        await conn.execute(
            "insert into public.subscriptions (tenant_id, plan_id, provider, status) "
            "values (%s::uuid, 'agency', 'manual', 'active')",
            (tenant_id,),
        )


async def _subir(api_client, user, nombre="ana_perez.pdf", texto=CV_TEXTO):
    respuesta = await api_client.post(
        "/upload", headers=bearer(user), files={"files": (nombre, make_pdf(texto), "application/pdf")}
    )
    return respuesta.json()["candidates"][0]


async def _purgar(cola: str) -> None:
    async with system_tx() as conn:
        await conn.execute(f"delete from pgmq.q_{queues._known(cola)}")


async def _mensajes(tenant_id: str) -> list[dict]:
    async with system_tx() as conn:
        return await (await conn.execute(
            "select id::text as id, to_email::text as to_email, subject_rendered, body_html_rendered, "
            "status::text as estado, fallback_to_sender, interview_id::text as interview_id, "
            "template_version, provider, attempts, last_error, provider_message_id, sent_at "
            "from public.email_messages where tenant_id = %s::uuid order by created_at",
            (tenant_id,),
        )).fetchall()


async def test_plantillas_del_sistema_y_del_tenant(api_client, user_factory):
    user = await user_factory()
    sistema = (await api_client.get("/settings/templates", headers=bearer(user))).json()
    assert set(sistema) == {"rejection", "interview"}
    assert set(sistema["interview"]) == {"subject", "body"}
    assert "{role}" in sistema["interview"]["subject"], "la plantilla llega con sus marcadores"

    guardado = await api_client.post(
        "/settings/templates", headers=bearer(user),
        json={"templates": {"interview": {"subject": "Entrevista en {company}", "body": "Hola {name}, te esperamos."}}},
    )
    assert guardado.status_code == 200
    propias = (await api_client.get("/settings/templates", headers=bearer(user))).json()
    assert propias["interview"]["subject"] == "Entrevista en {company}"
    assert propias["rejection"] == sistema["rejection"], "la de rechazo sigue siendo la del sistema"


async def test_viewer_no_edita_plantillas(api_client, user_factory):
    owner, viewer = await user_factory(), await user_factory()
    async with system_tx() as conn:
        await conn.execute(
            "insert into public.tenant_memberships (tenant_id, user_id, role, status, joined_at) "
            "values (%s::uuid, %s::uuid, 'viewer', 'active', now())",
            (owner.tenant_id, viewer.id),
        )
    respuesta = await api_client.post(
        "/settings/templates", headers={**bearer(viewer), "X-Tenant-Id": owner.tenant_id},
        json={"templates": {"rejection": {"subject": "x", "body": "y"}}},
    )
    assert respuesta.status_code == 403


async def test_envio_a_candidato_escapa_cambia_etapa_y_encola(api_client, user_factory):
    user = await user_factory()
    await _purgar(queues.EMAIL_OUTBOX)
    candidato = await _subir(api_client, user, nombre="ana_<script>alert(1)</script>.pdf")

    starter = await api_client.post(
        "/email/send-candidate", headers=bearer(user),
        json={"candidate_id": candidato["id"], "template_type": "interview"},
    )
    assert starter.status_code == 403 and starter.json()["detail"] == "Función Premium."

    await _plan_agency(user.tenant_id)
    enviado = await api_client.post(
        "/email/send-candidate", headers=bearer(user),
        json={"candidate_id": candidato["id"], "template_type": "interview", "status": "Entrevista"},
    )
    assert enviado.status_code == 200 and enviado.json()["fallback_to_sender"] is False

    [mensaje] = await _mensajes(user.tenant_id)
    assert (mensaje["estado"], mensaje["provider"], mensaje["to_email"]) == ("queued", "smtp_gmail", "ana.perez@example.com")
    cuerpo = mensaje["body_html_rendered"].lower()
    assert "<script>" not in cuerpo, "H18: el nombre del archivo no puede inyectar HTML"
    assert "&lt;script&gt;" in cuerpo
    assert "<" not in mensaje["subject_rendered"] and mensaje["interview_id"] is not None

    async with system_tx() as conn:
        entrevista = await (await conn.execute(
            "select status::text as estado, interview_type from public.interviews where tenant_id = %s::uuid",
            (user.tenant_id,),
        )).fetchone()
        evento = await (await conn.execute(
            "select reason::text as reason, to_stage::text as to_stage, email_message_id::text as email_message_id "
            "from public.candidate_stage_events where candidate_id = %s::uuid and to_stage = 'interview'",
            (candidato["id"],),
        )).fetchone()
        encolados = await (await conn.execute(
            "select message from pgmq.q_email_outbox where message ->> 'tenant_id' = %s", (user.tenant_id,)
        )).fetchall()
    assert (entrevista["estado"], entrevista["interview_type"]) == ("proposed", "screening")
    assert evento["reason"] == "email_interview" and evento["email_message_id"] == mensaje["id"]
    assert len(encolados) == 1 and encolados[0]["message"]["email_message_id"] == mensaje["id"]

    listado = (await api_client.get("/candidates", headers=bearer(user))).json()
    assert listado[0]["status"] == "Entrevista" and listado[0]["pipeline_stage"] == "interview"


async def test_rechazo_y_fallback_al_reclutador(api_client, user_factory):
    user = await user_factory()
    await _plan_agency(user.tenant_id)
    candidato = await _subir(api_client, user, nombre="marcos_ruiz.pdf", texto=CV_SIN_EMAIL)

    respuesta = await api_client.post(
        "/email/send-candidate", headers=bearer(user),
        json={"candidate_id": candidato["id"], "template_type": "rejection"},
    )
    assert respuesta.status_code == 200 and respuesta.json()["fallback_to_sender"] is True

    [mensaje] = await _mensajes(user.tenant_id)
    assert mensaje["to_email"] == user.email, "sin email del candidato, la copia va al reclutador"
    listado = (await api_client.get("/candidates", headers=bearer(user))).json()
    assert listado[0]["status"] == "Rechazado" and listado[0]["pipeline_stage"] == "rejected"

    ajeno = await api_client.post(
        "/email/send-candidate", headers=bearer(user),
        json={"candidate_id": "00000000-0000-4000-8000-000000000999", "template_type": "rejection"},
    )
    assert ajeno.status_code == 404

    plantilla_mala = await api_client.post(
        "/email/send-candidate", headers=bearer(user),
        json={"candidate_id": candidato["id"], "template_type": "no_existe"},
    )
    assert plantilla_mala.status_code == 400


async def test_reporte_de_talento(api_client, user_factory):
    user = await user_factory()
    await _plan_agency(user.tenant_id)
    candidato = await _subir(api_client, user)

    sin_analisis = await api_client.post(
        "/premium/send-report", headers=bearer(user),
        json={"candidate_id": candidato["id"], "target_email": "director@veebot-qa.dev"},
    )
    assert sin_analisis.status_code == 409

    await api_client.post("/seed", headers=bearer(user))
    con_analisis = (await api_client.get("/candidates", headers=bearer(user))).json()
    objetivo = next(fila for fila in con_analisis if fila["score"] > 0)
    respuesta = await api_client.post(
        "/premium/send-report", headers=bearer(user),
        json={"candidate_id": objetivo["id"], "target_email": "director@veebot-qa.dev"},
    )
    assert respuesta.status_code == 200 and respuesta.json()["message"] == "Reporte enviado exitosamente"
    mensaje = (await _mensajes(user.tenant_id))[-1]
    assert mensaje["to_email"] == "director@veebot-qa.dev" and "Reporte de Talento" in mensaje["body_html_rendered"]
    assert objetivo["name"] in mensaje["subject_rendered"]


async def test_contacto_guarda_y_avisa(api_client, fake_smtp):
    fake_smtp.reset()
    respuesta = await api_client.post("/contact", json={
        "firstName": "Laura", "lastName": "Gomez", "email": "laura@veebot-qa.dev",
        "message": "Quiero una demo <b>ya</b>",
    })
    assert respuesta.status_code == 200 and respuesta.json() == {"message": "Mensaje enviado al soporte"}

    async with system_tx() as conn:
        fila = await (await conn.execute(
            "select first_name, email::text as email, message from platform.contact_submissions "
            "where email = 'laura@veebot-qa.dev'"
        )).fetchone()
        await conn.execute("delete from platform.contact_submissions where email = 'laura@veebot-qa.dev'")
    assert fila["first_name"] == "Laura" and fila["message"] == "Quiero una demo <b>ya</b>"
    assert len(fake_smtp.sent) == 1
    assert "&lt;b&gt;ya&lt;/b&gt;" in fake_smtp.sent[0]["html"], "H18: el mensaje de contacto va escapado"
    assert fake_smtp.sent[0]["to"] == fake_smtp.sender_email


async def test_worker_email_outbox_envia_reintenta_y_es_idempotente(api_client, user_factory, fake_smtp):
    user = await user_factory()
    fake_smtp.reset()
    await _plan_agency(user.tenant_id)
    await _purgar(queues.EMAIL_OUTBOX)
    candidato = await _subir(api_client, user)
    await api_client.post(
        "/email/send-candidate", headers=bearer(user),
        json={"candidate_id": candidato["id"], "template_type": "interview"},
    )

    fake_smtp.fail = SmtpError("Error de conexión con el servidor de correo", 502, code="smtp")
    fallo = await drain_once(queues.EMAIL_OUTBOX, EmailOutboxHandler(fake_smtp), visibility_seconds=0)
    assert (fallo.retried, fallo.archived) == (1, 0), "un fallo de SMTP vuelve a la cola"
    mensaje = (await _mensajes(user.tenant_id))[0]
    assert (mensaje["estado"], mensaje["attempts"]) == ("failed", 1)
    assert mensaje["last_error"] == "Error de conexión con el servidor de correo"

    fake_smtp.fail = None
    ok = await drain_once(queues.EMAIL_OUTBOX, EmailOutboxHandler(fake_smtp), visibility_seconds=0)
    assert ok.archived == 1
    mensaje = (await _mensajes(user.tenant_id))[0]
    assert (mensaje["estado"], mensaje["attempts"]) == ("sent", 2)
    assert mensaje["provider_message_id"] and mensaje["sent_at"] is not None
    assert len(fake_smtp.sent) == 1 and fake_smtp.sent[0]["from_name"] == "VeeBot Recruiting"

    async with system_tx() as conn:
        await queues.send(conn, queues.EMAIL_OUTBOX, {
            "tenant_id": user.tenant_id, "email_message_id": mensaje["id"],
        })
    repetido = await drain_once(queues.EMAIL_OUTBOX, EmailOutboxHandler(fake_smtp), visibility_seconds=0)
    assert repetido.archived == 1 and len(fake_smtp.sent) == 1, "un mensaje ya enviado no se reenvía"
