"""Utilidades de tests: emails únicos, PDFs mínimos y cabeceras de autenticación."""
import uuid
from typing import Any


def unique_email(prefix: str = "test") -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}@veebot-qa.dev"


def make_pdf(text: str) -> bytes:
    """PDF 1.4 de una página con Helvetica, suficiente para que pypdf extraiga el texto (solo ASCII)."""
    operations = ["BT", "/F1 11 Tf", "14 TL", "72 760 Td"]
    for line in text.split("\n"):
        escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        operations.append(f"({escaped}) Tj T*")
    operations.append("ET")
    stream = "\n".join(operations).encode("latin-1")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    output = bytearray(b"%PDF-1.4\n")
    offsets = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(output))
        output += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"
    xref_offset = len(output)
    output += f"xref\n0 {len(objects) + 1}\n".encode() + b"0000000000 65535 f \n"
    for offset in offsets:
        output += f"{offset:010d} 00000 n \n".encode()
    output += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n".encode()
    return bytes(output)


def bearer(user: Any) -> dict[str, str]:
    return {"Authorization": f"Bearer {user.session.access_token}"}


class WhitespaceTokenizer:
    """Tokenizer de mentira para los tests: evita descargar MiniLM en cada ingesta."""

    def __call__(self, text: str, **kwargs: Any) -> dict[str, list[tuple[int, int]]]:
        import re

        return {"offset_mapping": [(m.start(), m.end()) for m in re.finditer(r"\S+", text)]}


# Valores de prueba para el webhook de Lemon Squeezy: no se usa nada del .env real
WEBHOOK_SECRET = "test-webhook-secret"
LEMON_VARIANT_ID = "999999"


class FakeSmtp:
    """Emisor SMTP falso: registra los envíos y puede simular fallos."""

    sender_email = "soporte@veebot-qa.dev"

    def __init__(self) -> None:
        self.sent: list[dict[str, Any]] = []
        self.configured = True
        self.fail: BaseException | None = None

    def reset(self) -> None:
        self.sent.clear()
        self.configured = True
        self.fail = None

    async def send(self, *, to: str, subject: str, html_body: str, from_name: str = "VeeBot AI") -> str:
        if self.fail is not None:
            raise self.fail
        self.sent.append({"to": to, "subject": subject, "html": html_body, "from_name": from_name})
        return f"<{len(self.sent)}@veebot-qa.dev>"


class FakeLemon:
    """Pasarela falsa: devuelve URLs fijas y registra con qué datos se la llamó."""

    checkout_url = "https://veebot.lemonsqueezy.com/checkout/test"
    portal_url = "https://app.lemonsqueezy.com/billing/test"
    fallback_portal_url = "https://app.lemonsqueezy.com/my-orders"

    def __init__(self) -> None:
        self.checkouts: list[dict[str, Any]] = []
        self.portals: list[str | None] = []
        self.configured = True
        self.variant_id = LEMON_VARIANT_ID

    def reset(self) -> None:
        self.checkouts.clear()
        self.portals.clear()

    async def create_checkout(self, *, tenant_id: str, user_id: str, email: str | None) -> str:
        self.checkouts.append({"tenant_id": tenant_id, "user_id": user_id, "email": email})
        return self.checkout_url

    async def customer_portal_url(self, customer_id: str | None) -> str:
        self.portals.append(customer_id)
        return self.portal_url if customer_id else self.fallback_portal_url


def lemon_signature(body: bytes) -> str:
    import hashlib
    import hmac

    return hmac.new(WEBHOOK_SECRET.encode(), body, hashlib.sha256).hexdigest()


def ai_result(
    text: str = "respuesta de prueba",
    data: Any = None,
    *,
    provider: str = "google",
    model: str = "gemini-2.5-flash",
) -> Any:
    """`AiResult` con tokens fijos, para que los tests comparen valores exactos."""
    from integrations.ai_base import AiResult

    return AiResult(
        text=text, data=data, provider=provider, model=model, finish_reason="STOP",
        prompt_tokens=100, output_tokens=50, thinking_tokens=10, cached_tokens=None, total_tokens=160,
        latency_ms=12, attempt_count=1, request_sha256="f" * 64, cost_usd=0.000155,
    )


gemini_result = ai_result  # compatibilidad con los tests anteriores a ADR-15


class FakeAi:
    """Router de IA falso con la misma firma que `AiRouter.generate`.

    `queue` acepta texto, dict (respuesta JSON) o una excepción para simular fallos. Responde como el
    proveedor que pide el template, así que sirve para verificar qué queda en `ai_requests.provider`.
    """

    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []
        self.responses: list[Any] = []

    def reset(self) -> None:
        self.calls.clear()
        self.responses.clear()

    def queue(self, *responses: Any) -> None:
        self.responses.extend(responses)

    async def generate(self, template: Any, variables: dict[str, Any], history: Any = None) -> Any:
        provider = getattr(template, "provider", "google")
        self.calls.append({
            "feature": template.feature, "provider": provider,
            "variables": variables, "history": list(history or []),
        })
        siguiente = self.responses.pop(0) if self.responses else "respuesta de prueba"
        if isinstance(siguiente, BaseException):
            raise siguiente
        if isinstance(siguiente, dict):
            import json

            return ai_result(json.dumps(siguiente), siguiente, provider=provider, model=template.model)
        return ai_result(str(siguiente), None, provider=provider, model=template.model)


FakeGemini = FakeAi  # compatibilidad


class FakeEmbedder:
    """Vectores deterministas de 384 dimensiones, sin cargar MiniLM."""

    def __init__(self) -> None:
        self.calls: list[list[str]] = []

    def embed(self, texts: list[str]) -> list[list[float]]:
        self.calls.append(list(texts))
        return [[(len(texto) % 10) / 10 or 0.1] * 384 for texto in texts]

    async def embed_async(self, texts: list[str]) -> list[list[float]]:
        return self.embed(texts)


class FakeVectorIndex:
    """Índice de Pinecone en memoria: upsert, query, list y delete con la misma interfaz."""

    def __init__(self) -> None:
        self.vectors: dict[tuple[str, str], dict[str, Any]] = {}
        self.queries: list[dict[str, Any]] = []
        self.fail_upsert: Exception | None = None

    def upsert(self, *, vectors: list[dict[str, Any]], namespace: str) -> None:
        if self.fail_upsert is not None:
            raise self.fail_upsert
        for vector in vectors:
            self.vectors[(namespace, vector["id"])] = vector

    def query(self, **kwargs: Any) -> Any:
        from types import SimpleNamespace

        self.queries.append(kwargs)
        namespace = kwargs["namespace"]
        candidato = (kwargs.get("filter") or {}).get("candidate_id", {}).get("$eq")
        encontrados = [
            SimpleNamespace(id=vector_id, score=0.9)
            for (ns, vector_id), vector in sorted(self.vectors.items())
            if ns == namespace and (candidato is None or vector["metadata"]["candidate_id"] == candidato)
        ]
        return SimpleNamespace(matches=encontrados[: kwargs.get("top_k", 8)])

    def list(self, *, prefix: str, namespace: str) -> Any:
        ids = sorted(vid for ns, vid in self.vectors if ns == namespace and vid.startswith(prefix))
        for start in range(0, len(ids), 50):
            yield ids[start:start + 50]

    def delete(self, *, namespace: str, ids: list[str] | None = None, delete_all: bool = False) -> None:
        if delete_all:
            self.vectors = {clave: valor for clave, valor in self.vectors.items() if clave[0] != namespace}
            return
        for vector_id in ids or []:
            self.vectors.pop((namespace, vector_id), None)
