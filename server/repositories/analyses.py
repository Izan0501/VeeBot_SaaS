"""Análisis de CV y skills (Flujo_Scoring, ADR_07_Estado_Descompuesto).

Escritura solo del backend: estas tablas no tienen políticas de INSERT, así que se usan con `system_tx`
después de verificar el acceso. El trigger `demote_previous_analysis` deja un único análisis vigente.
"""
import re
import unicodedata
from typing import Any

from psycopg import AsyncConnection
from psycopg.types.json import Jsonb

_SPACES = re.compile(r"\s+")

_INSERT_ANALYSIS_SQL = """
insert into public.candidate_analyses (
  tenant_id, candidate_id, document_id, ai_request_id, prompt_template_id, inferred_role, role_family,
  score, summary, score_breakdown, fit_tier, threshold_snapshot, auto_rejected, raw_response
) values (
  %(tenant_id)s::uuid, %(candidate_id)s::uuid, %(document_id)s::uuid, %(ai_request_id)s::uuid,
  %(prompt_template_id)s::uuid, %(inferred_role)s, %(role_family)s, %(score)s, %(summary)s,
  %(score_breakdown)s, %(fit_tier)s::public.fit_tier, %(threshold_snapshot)s, %(auto_rejected)s, %(raw_response)s
)
returning id::text as id
"""

_UPSERT_SKILL_SQL = """
insert into public.skills (tenant_id, name, normalized_name)
values (%s::uuid, %s, %s)
on conflict (tenant_id, normalized_name) do update set name = public.skills.name
returning id::text as id
"""

_INSERT_CANDIDATE_SKILL_SQL = """
insert into public.candidate_skills (tenant_id, candidate_id, skill_id, analysis_id, position)
values (%s::uuid, %s::uuid, %s::uuid, %s::uuid, %s)
on conflict (candidate_id, skill_id) do update
  set analysis_id = excluded.analysis_id, position = excluded.position
"""


def normalize_skill(name: str) -> str:
    """Sin acentos, en minúsculas y con espacios simples: `Node.JS` y `node.js` son la misma skill."""
    sin_acentos = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return _SPACES.sub(" ", sin_acentos).strip().lower()


async def current_for_document(
    conn: AsyncConnection, tenant_id: str, candidate_id: str, document_id: str
) -> str | None:
    """Idempotencia del worker: si ya hay análisis vigente de ese documento, no se vuelve a llamar a la IA."""
    row = await (await conn.execute(
        "select id::text as id from public.candidate_analyses "
        "where tenant_id = %s and candidate_id = %s and document_id = %s and is_current",
        (tenant_id, candidate_id, document_id),
    )).fetchone()
    return row["id"] if row else None


async def insert_analysis(
    conn: AsyncConnection,
    *,
    tenant_id: str,
    candidate_id: str,
    prompt_template_id: str,
    inferred_role: str,
    score: int,
    summary: str,
    fit_tier: str,
    threshold_snapshot: int,
    auto_rejected: bool = False,
    document_id: str | None = None,
    ai_request_id: str | None = None,
    role_family: str | None = None,
    score_breakdown: dict[str, Any] | None = None,
    raw_response: dict[str, Any] | None = None,
) -> str:
    row = await (await conn.execute(_INSERT_ANALYSIS_SQL, {
        "tenant_id": tenant_id, "candidate_id": candidate_id, "document_id": document_id,
        "ai_request_id": ai_request_id, "prompt_template_id": prompt_template_id,
        "inferred_role": inferred_role[:200], "role_family": role_family,
        "score": score, "summary": summary,
        "score_breakdown": Jsonb(score_breakdown) if score_breakdown is not None else None,
        "fit_tier": fit_tier, "threshold_snapshot": threshold_snapshot, "auto_rejected": auto_rejected,
        "raw_response": Jsonb(raw_response or {}),
    })).fetchone()
    return row["id"]


async def replace_skills(
    conn: AsyncConnection, *, tenant_id: str, candidate_id: str, analysis_id: str, skills: list[str]
) -> int:
    """Cada re-análisis reemplaza las skills del candidato ([[Tabla_Candidate_Skills]])."""
    await conn.execute(
        "delete from public.candidate_skills where tenant_id = %s and candidate_id = %s", (tenant_id, candidate_id)
    )
    vistas: set[str] = set()
    posicion = 0
    for nombre in skills:
        limpio = nombre.strip()[:80]
        normalizado = normalize_skill(limpio)
        if not normalizado or normalizado in vistas:
            continue
        vistas.add(normalizado)
        skill = await (await conn.execute(_UPSERT_SKILL_SQL, (tenant_id, limpio, normalizado))).fetchone()
        await conn.execute(
            _INSERT_CANDIDATE_SKILL_SQL, (tenant_id, candidate_id, skill["id"], analysis_id, posicion)
        )
        posicion += 1
    return posicion
