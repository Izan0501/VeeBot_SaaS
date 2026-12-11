"""Armado del contexto que entra en los prompts (Pipeline_Vectorial), sin E/S.

El texto ya viene de Postgres, nunca directo de Pinecone: acá solo se recorta y se ordena para que el
prompt sea estable y acotado.
"""
from typing import Any

TWIN_CONTEXT_CHARS = 6000
ASSISTANT_CONTEXT_CHARS = 6000
VERSUS_EVIDENCE_CHARS = 1200
MAX_SKILLS = 5


def truncate(text: str, max_chars: int) -> str:
    text = (text or "").strip()
    return text if len(text) <= max_chars else text[:max_chars].rstrip() + "…"


def chunk_context(chunks: list[dict[str, Any]], max_chars: int = TWIN_CONTEXT_CHARS) -> str:
    """Fragmentos del CV, en orden de `chunk_index`, cortando al llegar al presupuesto."""
    partes: list[str] = []
    usados = 0
    for chunk in sorted(chunks, key=lambda c: (c.get("candidate_id", ""), c.get("chunk_index", 0))):
        contenido = (chunk.get("content") or "").strip()
        if not contenido:
            continue
        if usados + len(contenido) > max_chars:
            partes.append(truncate(contenido, max(0, max_chars - usados)))
            break
        partes.append(contenido)
        usados += len(contenido)
    return "\n\n".join(parte for parte in partes if parte)


def candidates_context(candidates: list[dict[str, Any]], max_candidates: int = 20) -> str:
    """Una línea por candidato: es lo que el asistente necesita para responder sobre el pool."""
    if not candidates:
        return "El usuario no tiene candidatos cargados aún. Ayúdalo con dudas generales de RRHH."
    lineas = ["Tengo acceso a los siguientes candidatos en mi base de datos:"]
    for candidato in candidates[:max_candidates]:
        skills = ", ".join((candidato.get("skills") or [])[:MAX_SKILLS])
        rol = candidato.get("inferred_role") or "Sin analizar"
        score = candidato.get("score")
        lineas.append(
            f"- {candidato.get('full_name')} ({rol}): Score {score if score is not None else 'pendiente'}."
            + (f" Skills: {skills}." if skills else "")
        )
    return "\n".join(lineas)


def evidence_by_candidate(
    chunks: list[dict[str, Any]], candidate_id: str, max_chars: int = VERSUS_EVIDENCE_CHARS
) -> str:
    propios = [chunk for chunk in chunks if chunk.get("candidate_id") == candidate_id]
    return chunk_context(propios, max_chars)


def skills_text(skills: list[str] | None) -> str:
    return ", ".join(skills or []) or "sin skills registradas"
