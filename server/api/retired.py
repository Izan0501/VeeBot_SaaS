"""Endpoints retirados: responden 410 Gone con el motivo (Contrato_API_Compat).

Siguen declarados para que una pantalla vieja reciba un error claro en vez de un 404 ambiguo.
"""
from fastapi import APIRouter, HTTPException, status

router = APIRouter(tags=["Retirados"])

RETIRADOS = {
    ("POST", "/chats/save"): "la IA solo se ejecuta en el backend (ADR-05)",
    ("POST", "/twins/{candidate_id}/memory/save"): "la IA solo se ejecuta en el backend (ADR-05)",
    ("POST", "/simulate/chat"): "duplicaba el Digital Twin sin verificar el candidato (H02)",
    ("PATCH", "/candidates/{candidate_id}/analysis"): "el score lo calcula el backend (H04)",
    ("POST", "/auth/verify-email"): "permitía enumerar usuarios (H03)",
    ("POST", "/auth/reset-password-direct"): "cambiaba la contraseña sin autenticación (H03)",
}


def _gone(motivo: str) -> None:
    raise HTTPException(status.HTTP_410_GONE, f"Endpoint retirado: {motivo}.")


@router.post("/chats/save")
async def chats_save() -> None:
    _gone(RETIRADOS[("POST", "/chats/save")])


@router.post("/twins/{candidate_id}/memory/save")
async def twin_memory_save(candidate_id: str) -> None:
    _gone(RETIRADOS[("POST", "/twins/{candidate_id}/memory/save")])


@router.post("/simulate/chat")
async def simulate_chat() -> None:
    _gone(RETIRADOS[("POST", "/simulate/chat")])


@router.patch("/candidates/{candidate_id}/analysis")
async def save_candidate_analysis(candidate_id: str) -> None:
    _gone(RETIRADOS[("PATCH", "/candidates/{candidate_id}/analysis")])


@router.post("/auth/verify-email")
async def verify_email() -> None:
    _gone(RETIRADOS[("POST", "/auth/verify-email")])


@router.post("/auth/reset-password-direct")
async def reset_password_direct() -> None:
    _gone(RETIRADOS[("POST", "/auth/reset-password-direct")])
