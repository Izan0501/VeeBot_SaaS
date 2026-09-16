"""Plantillas de `platform.prompt_templates` y su renderizado (Tabla_Prompt_Templates)."""
import re
from dataclasses import dataclass
from typing import Any

_PLACEHOLDER = re.compile(r"\{([a-z][a-z0-9_]*)\}")


@dataclass(frozen=True)
class PromptTemplate:
    id: str
    feature: str
    version: int
    model: str
    system_prompt: str
    user_prompt_template: str | None
    temperature: float | None
    max_output_tokens: int | None
    response_schema: dict[str, Any] | None
    # Proveedor preferido (ADR-15). Es una preferencia: `ai_router` usa el otro si este no puede.
    provider: str = "google"


class MissingPromptVariable(KeyError):
    """La plantilla usa un marcador `{variable}` que no se proveyó."""


def placeholders(template: str) -> set[str]:
    return set(_PLACEHOLDER.findall(template))


def render_prompt(template: str, variables: dict[str, Any]) -> str:
    """Reemplaza solo marcadores `{variable}`; las llaves de los ejemplos JSON quedan intactas.

    Los valores no se vuelven a escanear, así que un CV que contenga `{algo}` no puede inyectar marcadores.
    """

    def replace(match: re.Match[str]) -> str:
        name = match.group(1)
        if name not in variables:
            raise MissingPromptVariable(name)
        return str(variables[name])

    return _PLACEHOLDER.sub(replace, template)
