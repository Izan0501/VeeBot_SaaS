"""Render de emails con escape obligatorio (H18_HTML_Injection_Emails), sin E/S.

Todo valor que entra al HTML pasa por `html.escape`: el nombre del candidato sale del nombre de un
archivo y el resumen lo escribe la IA, así que los controla un tercero. El asunto viaja en texto plano
y sin saltos de línea, para que no se puedan inyectar cabeceras SMTP.
"""
import html
import re
from dataclasses import dataclass

PLACEHOLDER = re.compile(r"\{([a-z_][a-z0-9_]*)\}")
BRAND_FOOTER = (
    "Este correo fue enviado automáticamente por "
    "<strong style='color:#6366f1;'>VeeBot AI</strong>, plataforma de reclutamiento inteligente.<br>"
    "Si crees que esto es un error, ignóralo con tranquilidad."
)
_PARAGRAPH = "font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#374151;line-height:1.8;margin:0 0 16px;"


class MissingEmailVariable(KeyError):
    """La plantilla usa un marcador que no se puede resolver."""


@dataclass(frozen=True)
class RenderedEmail:
    subject: str
    body_html: str


def _clean_subject(text: str) -> str:
    # Sin CR/LF: evita inyección de cabeceras en el mensaje SMTP
    return re.sub(r"[\r\n]+", " ", text).strip()[:250]


def render_template(subject: str, body_text: str, variables: dict[str, str]) -> RenderedEmail:
    """Reemplaza `{variable}` por su valor: escapado en el cuerpo HTML, plano en el asunto."""
    faltantes = {
        nombre for nombre in PLACEHOLDER.findall(subject) + PLACEHOLDER.findall(body_text)
        if nombre not in variables
    }
    if faltantes:
        raise MissingEmailVariable(sorted(faltantes))

    def plano(match: re.Match[str]) -> str:
        return str(variables[match.group(1)])

    def escapado(match: re.Match[str]) -> str:
        return html.escape(str(variables[match.group(1)]))

    cuerpo = PLACEHOLDER.sub(escapado, html.escape(body_text))
    parrafos = "".join(f"<p style=\"{_PARAGRAPH}\">{linea}</p>" for linea in cuerpo.split("\n") if linea.strip())
    return RenderedEmail(subject=_clean_subject(PLACEHOLDER.sub(plano, subject)), body_html=parrafos)


def wrap_html(body_rows: str, footer_note: str | None = None) -> str:
    """Wrapper de marca con tablas y estilos inline, igual que el actual (Outlook y Gmail)."""
    return f"""<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#eef0f8;">
<table width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#eef0f8">
  <tr><td align="center" style="padding:40px 16px;">
    <table width="600" cellpadding="0" cellspacing="0" border="0"
           style="max-width:600px;width:100%;background:#ffffff;border-radius:20px;overflow:hidden;
                  box-shadow:0 8px 48px rgba(30,27,75,0.18);">
      <tr><td bgcolor="#1e1b4b" align="center" style="padding:44px 40px 36px;">
        <table cellpadding="0" cellspacing="0" border="0"><tr>
          <td width="60" height="60" bgcolor="#6366f1" align="center" valign="middle" style="border-radius:16px;">
            <span style="font-family:Georgia,serif;font-size:28px;font-weight:bold;color:#ffffff;
                         line-height:60px;display:block;">V</span>
          </td>
        </tr></table>
        <p style="font-family:Georgia,serif;font-size:32px;font-weight:bold;color:#ffffff;
                  letter-spacing:-0.5px;margin:16px 0 4px 0;line-height:1;">VeeBot</p>
        <p style="font-family:Arial,Helvetica,sans-serif;font-size:10px;color:rgba(255,255,255,0.45);
                  letter-spacing:4px;text-transform:uppercase;margin:0;">AI&nbsp;Recruiter</p>
      </td></tr>
      <tr><td height="4" bgcolor="#6366f1"></td></tr>
      {body_rows}
      <tr><td bgcolor="#f4f4fc" style="padding:28px 40px;border-top:1px solid #e8e8f4;">
        <p style="font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#9090b8;text-align:center;
                  margin:0;line-height:1.7;">{footer_note or BRAND_FOOTER}</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>
"""


def candidate_rows(*, body_html: str, candidate_name: str, role: str, score: int | None) -> str:
    """Saludo, cuerpo de la plantilla y la ficha del candidato."""
    nombre = html.escape(candidate_name)
    primer_nombre = html.escape(candidate_name.split(" ")[0] if candidate_name else "Candidato")
    inicial = html.escape((candidate_name or "?")[:1].upper())
    return f"""
      <tr><td style="padding:44px 40px 0;">
        <p style="font-family:Georgia,serif;font-size:20px;font-weight:bold;color:#1e1b4b;
                  margin:0 0 28px;letter-spacing:-0.2px;">Hola, {primer_nombre} 👋</p>
        {body_html}
      </td></tr>
      <tr><td style="padding:28px 40px;">
        <table cellpadding="0" cellspacing="0" border="0" style="background:#f4f4fc;border-radius:12px;width:100%;">
          <tr><td style="padding:20px 24px;">
            <table cellpadding="0" cellspacing="0" border="0" width="100%"><tr>
              <td width="40" height="40" bgcolor="#6366f1" align="center" valign="middle" style="border-radius:10px;">
                <span style="font-family:Georgia,serif;font-size:18px;font-weight:bold;color:#fff;
                             display:block;line-height:40px;">{inicial}</span>
              </td>
              <td style="padding-left:14px;">
                <p style="font-family:Arial,sans-serif;font-size:15px;font-weight:700;color:#1e1b4b;
                          margin:0;">{nombre}</p>
                <p style="font-family:Arial,sans-serif;font-size:13px;color:#6b7280;
                          margin:2px 0 0;">{html.escape(role or "Postulante")}</p>
              </td>
              <td align="right" valign="middle">
                <span style="font-family:Arial,sans-serif;font-size:11px;font-weight:700;color:#6366f1;
                             letter-spacing:1.5px;text-transform:uppercase;background:#ede9fe;
                             padding:4px 10px;border-radius:20px;">Score {score if score is not None else "?"}/100</span>
              </td>
            </tr></table>
          </td></tr>
        </table>
      </td></tr>
    """


def report_rows(*, candidate_name: str, role: str, score: int, skills: list[str], summary: str) -> str:
    puntaje = max(0, min(100, score))
    color = "#16a34a" if puntaje >= 75 else ("#f59e0b" if puntaje >= 50 else "#ef4444")
    etiqueta = "Excelente" if puntaje >= 75 else ("Bueno" if puntaje >= 50 else "Bajo")
    insignias = "".join(
        f'<td style="padding:4px;"><span style="display:inline-block;background:#ede9fe;color:#6d28d9;'
        f'font-family:Arial,sans-serif;font-size:12px;font-weight:600;padding:4px 12px;border-radius:20px;'
        f'white-space:nowrap;">{html.escape(skill)}</span></td>'
        for skill in skills[:8]
    )
    return f"""
      <tr><td style="padding:40px 40px 0;">
        <p style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;color:#6366f1;letter-spacing:3px;
                  text-transform:uppercase;margin:0 0 8px;">Reporte de Talento</p>
        <p style="font-family:Georgia,serif;font-size:26px;font-weight:bold;color:#1e1b4b;
                  margin:0 0 4px;">{html.escape(candidate_name)}</p>
        <p style="font-family:Arial,sans-serif;font-size:14px;color:#6b7280;
                  margin:0;">{html.escape(role or "Sin rol")}</p>
      </td></tr>
      <tr><td style="padding:28px 40px 0;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0"
               style="background:#f8f8fc;border-radius:12px;padding:20px;"><tr><td>
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="font-family:Arial,sans-serif;font-size:13px;font-weight:700;color:#374151;">Score IA</td>
            <td align="right" style="font-family:Georgia,serif;font-size:22px;font-weight:bold;color:{color};">
              {puntaje}/100 <span style="font-family:Arial,sans-serif;font-size:11px;font-weight:600;
                                        color:{color};">({etiqueta})</span></td>
          </tr></table>
          <table width="100%" cellpadding="0" cellspacing="0" border="0"
                 style="margin-top:12px;background:#e5e7eb;border-radius:99px;overflow:hidden;height:8px;"><tr>
            <td width="{puntaje}%" height="8" bgcolor="{color}" style="border-radius:99px;"></td>
            <td width="{100 - puntaje}%"></td>
          </tr></table>
        </td></tr></table>
      </td></tr>
      <tr><td style="padding:24px 40px 0;">
        <p style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;color:#9090b8;letter-spacing:2px;
                  text-transform:uppercase;margin:0 0 12px;">Habilidades detectadas</p>
        <table cellpadding="0" cellspacing="0" border="0"><tr>{insignias}</tr></table>
      </td></tr>
      <tr><td style="padding:24px 40px 40px;">
        <p style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;color:#9090b8;letter-spacing:2px;
                  text-transform:uppercase;margin:0 0 12px;">Resumen del perfil</p>
        <p style="font-family:Arial,sans-serif;font-size:15px;color:#374151;line-height:1.75;margin:0;
                  border-left:3px solid #6366f1;padding-left:16px;">{html.escape(summary)}</p>
      </td></tr>
    """


def contact_rows(*, first_name: str, last_name: str, email: str, message: str) -> str:
    return f"""
      <tr><td style="padding:40px 40px 0;">
        <p style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;color:#6366f1;letter-spacing:3px;
                  text-transform:uppercase;margin:0 0 8px;">Nuevo mensaje de contacto</p>
        <p style="font-family:Georgia,serif;font-size:22px;font-weight:bold;color:#1e1b4b;margin:0 0 24px;
                  letter-spacing:-0.2px;">{html.escape(first_name)} {html.escape(last_name)}</p>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f4fc;border-radius:12px;">
          <tr><td style="padding:20px 24px;">
            <p style="font-family:Arial,sans-serif;font-size:12px;color:#9090b8;font-weight:700;letter-spacing:2px;
                      text-transform:uppercase;margin:0 0 4px;">Email</p>
            <p style="font-family:Arial,sans-serif;font-size:14px;color:#374151;margin:0;
                      font-weight:600;">{html.escape(email)}</p>
          </td></tr>
        </table>
      </td></tr>
      <tr><td style="padding:24px 40px 40px;">
        <p style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;color:#9090b8;letter-spacing:2px;
                  text-transform:uppercase;margin:0 0 12px;">Mensaje</p>
        <p style="font-family:Arial,sans-serif;font-size:15px;color:#374151;line-height:1.8;margin:0;
                  border-left:3px solid #6366f1;padding-left:16px;">{html.escape(message)}</p>
      </td></tr>
    """
