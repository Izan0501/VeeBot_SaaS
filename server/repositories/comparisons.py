"""Comparaciones Versus AI con caché (Tabla_Versus_AI, Flujo_Versus_AI).

La clave de caché es `(tenant_id, analysis_a_id, analysis_b_id, prompt_template_id)`: si los dos análisis
vigentes no cambiaron, la comparación ya está hecha y no se llama a Gemini ni se consume cuota.
"""
from typing import Any

from psycopg import AsyncConnection

MAX_REASON_CHARS = 200  # CHECK de candidate_comparisons
MAX_ADVANTAGE_CHARS = 500  # CHECK de comparison_advantages

_CURRENT_ANALYSES_SQL = """
select a.id::text as analysis_id, a.candidate_id::text as candidate_id, c.full_name,
       a.inferred_role, a.score, a.summary,
       coalesce(array_agg(s.name order by cs.position) filter (where s.name is not null), '{}') as skills
from public.candidate_analyses a
join public.candidates c on c.tenant_id = a.tenant_id and c.id = a.candidate_id
left join public.candidate_skills cs on cs.tenant_id = a.tenant_id and cs.analysis_id = a.id
left join public.skills s on s.tenant_id = cs.tenant_id and s.id = cs.skill_id
where a.tenant_id = %s and a.candidate_id = any(%s::uuid[]) and a.is_current
group by a.id, a.candidate_id, c.full_name, a.inferred_role, a.score, a.summary
"""

_CACHED_SQL = """
select id::text as id, candidate_a_id::text as candidate_a_id, candidate_b_id::text as candidate_b_id,
       winner_candidate_id::text as winner_candidate_id, reason, verdict
from public.candidate_comparisons
where tenant_id = %(tenant_id)s
  and prompt_template_id = %(prompt_template_id)s::uuid
  and ((analysis_a_id = %(analysis_a)s::uuid and analysis_b_id = %(analysis_b)s::uuid)
    or (analysis_a_id = %(analysis_b)s::uuid and analysis_b_id = %(analysis_a)s::uuid))
"""

_INSERT_SQL = """
insert into public.candidate_comparisons (
  tenant_id, candidate_a_id, candidate_b_id, analysis_a_id, analysis_b_id, winner_candidate_id,
  reason, verdict, prompt_template_id, ai_request_id, requested_by
) values (
  %(tenant_id)s::uuid, %(candidate_a_id)s::uuid, %(candidate_b_id)s::uuid, %(analysis_a_id)s::uuid,
  %(analysis_b_id)s::uuid, %(winner_candidate_id)s::uuid, %(reason)s, %(verdict)s,
  %(prompt_template_id)s::uuid, %(ai_request_id)s::uuid, (select auth.uid())
)
on conflict (tenant_id, analysis_a_id, analysis_b_id, prompt_template_id) do nothing
returning id::text as id
"""

_ADVANTAGES_SQL = """
select side, text from public.comparison_advantages
where tenant_id = %s and comparison_id = %s
order by side, position
"""


async def current_analyses(
    conn: AsyncConnection, tenant_id: str, candidate_ids: list[str]
) -> dict[str, dict[str, Any]]:
    """Indexado por `candidate_id`; si falta alguno, ese candidato no tiene análisis vigente."""
    filas = await (await conn.execute(_CURRENT_ANALYSES_SQL, (tenant_id, candidate_ids))).fetchall()
    return {fila["candidate_id"]: fila for fila in filas}


async def cached(
    conn: AsyncConnection, *, tenant_id: str, analysis_a: str, analysis_b: str, prompt_template_id: str
) -> dict[str, Any] | None:
    """Busca en los dos órdenes: comparar A con B es lo mismo que comparar B con A."""
    return await (await conn.execute(_CACHED_SQL, {
        "tenant_id": tenant_id, "analysis_a": analysis_a, "analysis_b": analysis_b,
        "prompt_template_id": prompt_template_id,
    })).fetchone()


async def advantages(conn: AsyncConnection, tenant_id: str, comparison_id: str) -> dict[str, list[str]]:
    filas = await (await conn.execute(_ADVANTAGES_SQL, (tenant_id, comparison_id))).fetchall()
    resultado: dict[str, list[str]] = {"A": [], "B": []}
    for fila in filas:
        resultado.setdefault(fila["side"], []).append(fila["text"])
    return resultado


async def insert_comparison(
    conn: AsyncConnection,
    *,
    tenant_id: str,
    candidate_a_id: str,
    candidate_b_id: str,
    analysis_a_id: str,
    analysis_b_id: str,
    winner_candidate_id: str | None,
    reason: str,
    verdict: str,
    prompt_template_id: str,
    ai_request_id: str | None,
    advantages_a: list[str],
    advantages_b: list[str],
) -> str | None:
    """`None` = otro pedido simultáneo ya la insertó; hay que releer la caché."""
    row = await (await conn.execute(_INSERT_SQL, {
        "tenant_id": tenant_id, "candidate_a_id": candidate_a_id, "candidate_b_id": candidate_b_id,
        "analysis_a_id": analysis_a_id, "analysis_b_id": analysis_b_id,
        "winner_candidate_id": winner_candidate_id, "reason": reason[:MAX_REASON_CHARS], "verdict": verdict,
        "prompt_template_id": prompt_template_id, "ai_request_id": ai_request_id,
    })).fetchone()
    if row is None:
        return None
    comparison_id = row["id"]
    for side, textos in (("A", advantages_a), ("B", advantages_b)):
        for position, texto in enumerate(textos):
            await conn.execute(
                "insert into public.comparison_advantages (tenant_id, comparison_id, side, position, text) "
                "values (%s::uuid, %s::uuid, %s, %s, %s)",
                (tenant_id, comparison_id, side, position, str(texto)[:MAX_ADVANTAGE_CHARS]),
            )
    return comparison_id
