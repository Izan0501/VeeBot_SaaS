"""Plantilla de prompt activa por feature (`platform.prompt_templates`, solo con `system_tx`)."""
from psycopg import AsyncConnection

from domain.prompts import PromptTemplate

_ACTIVE_PROMPT_SQL = """
select id::text as id, feature::text as feature, version, model, system_prompt, user_prompt_template,
       temperature::float8 as temperature, max_output_tokens, response_schema, provider
from platform.prompt_templates
where feature = %s::public.ai_feature
  and is_active
"""


class PromptNotFound(LookupError):
    """No hay plantilla activa para la feature."""


async def get_active_prompt(conn: AsyncConnection, feature: str) -> PromptTemplate:
    row = await (await conn.execute(_ACTIVE_PROMPT_SQL, (feature,))).fetchone()
    if row is None:
        raise PromptNotFound(feature)
    return PromptTemplate(**row)
