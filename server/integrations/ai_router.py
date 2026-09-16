"""Router de proveedores de IA (ADR-15).

Elige el gateway con `PromptTemplate.provider` y, si ese proveedor está saturado o sin clave, reintenta
con el otro. El resto del backend llama a `generate` sin saber quién va a responder; `AiResult.provider`
dice quién respondió de verdad y eso es lo que se registra en `ai_requests`.
"""
import logging
from typing import Any

from dataclasses import replace

from domain.prompts import PromptTemplate
from integrations.ai_base import AiError, AiResult, ChatTurn

logger = logging.getLogger("veebot.ai.router")

DEFAULT_PROVIDER = "google"
# Al cambiar de proveedor hay que cambiar de modelo: el otro no conoce el nombre del modelo del template.
FALLBACK_MODELS: dict[str, str] = {
    "google": "gemini-3.5-flash-lite",
    "groq": "llama-3.3-70b-versatile",
}
# Solo estas fallas justifican probar con el otro proveedor: un prompt inválido falla igual en los dos.
FALLBACK_CODES = frozenset({"not_configured"})
FALLBACK_STATUSES = frozenset({"rate_limited", "timeout"})
# 404 = el proveedor no conoce ese modelo (retirado o sin acceso con esa clave). Es específico del
# proveedor, así que el otro puede responder perfectamente: se probó en vivo y un modelo dado de baja
# sigue apareciendo en ListModels pero devuelve 404 en generateContent.
FALLBACK_HTTP_STATUS = frozenset({404})


class AiRouter:
    def __init__(self, gateways: dict[str, Any], *, fallback: bool = True) -> None:
        self._gateways = {nombre: gateway for nombre, gateway in gateways.items() if gateway is not None}
        self._fallback = fallback

    def _orden(self, provider: str | None) -> list[str]:
        preferido = provider if provider in self._gateways else DEFAULT_PROVIDER
        orden = [preferido] if preferido in self._gateways else []
        if self._fallback:
            orden += [nombre for nombre in self._gateways if nombre != preferido]
        return orden

    async def generate(
        self,
        template: PromptTemplate,
        variables: dict[str, Any],
        history: list[ChatTurn] | None = None,
    ) -> AiResult:
        orden = self._orden(template.provider)
        if not orden:
            raise AiError("La IA no está configurada en el servidor.", 503, code="not_configured")

        primero: AiError | None = None
        for posicion, nombre in enumerate(orden):
            usado = template if nombre == template.provider else self._para(template, nombre)
            try:
                return await self._gateways[nombre].generate(usado, variables, history)
            except AiError as error:
                primero = primero or error
                reintentable = (
                    error.code in FALLBACK_CODES
                    or error.request_status in FALLBACK_STATUSES
                    or error.http_status in FALLBACK_HTTP_STATUS
                )
                if posicion == len(orden) - 1 or not reintentable:
                    # Se propaga el error del proveedor **preferido**: es el que explica la causa. Si se
                    # devolviera el último, un "Groq sin configurar" taparía el fallo real de Gemini.
                    raise primero from error
                logger.warning(
                    "El proveedor %s falló (%s): se reintenta con %s", nombre, error.code, orden[posicion + 1]
                )
        raise primero if primero else AiError("No se pudo obtener respuesta de la IA.", 502, code="no_provider")

    @staticmethod
    def _para(template: PromptTemplate, provider: str) -> PromptTemplate:
        return replace(template, provider=provider, model=FALLBACK_MODELS.get(provider, template.model))
