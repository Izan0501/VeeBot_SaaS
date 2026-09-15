"""Errores de dominio y de Postgres traducidos a respuestas `{"detail": ...}` en español."""
import logging

import psycopg
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

logger = logging.getLogger("veebot.errors")


class ServiceError(Exception):
    """Error con un `detail` seguro para el cliente: servicios externos o reglas de negocio."""

    def __init__(self, detail: str, status_code: int = 502, *, code: str | None = None) -> None:
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code
        self.code = code


# SQLSTATE → (status HTTP, detail genérico)
_SQLSTATE_RESPONSES = {
    "42501": (403, "No tienes permisos para esta acción."),
    "23505": (409, "El recurso ya existe."),
    "23503": (409, "El recurso relacionado no existe o pertenece a otro tenant."),
    "23514": (400, "Los datos no cumplen las reglas de validación."),
    "22P02": (400, "Formato de dato inválido."),
    "22023": (400, "Parámetro inválido."),
    "54000": (403, "Se alcanzó el límite permitido."),
}
# Nuestras funciones lanzan estos códigos con RAISE y un mensaje propio en español
_OWN_MESSAGE_SQLSTATES = frozenset({"23514", "22023", "54000"})


def db_error_response(exc: psycopg.Error) -> JSONResponse:
    if isinstance(exc, psycopg.OperationalError):
        logger.error("Postgres no disponible: %s", type(exc).__name__)
        return JSONResponse(status_code=503, content={"detail": "La base de datos no está disponible."})
    sqlstate = exc.sqlstate or ""
    status_code, detail = _SQLSTATE_RESPONSES.get(sqlstate, (500, "Error interno de base de datos."))
    diag = exc.diag
    if sqlstate in _OWN_MESSAGE_SQLSTATES and diag.constraint_name is None and diag.message_primary:
        detail = diag.message_primary
    if status_code >= 500:
        logger.error("Error de Postgres no mapeado: sqlstate=%s", sqlstate)
    return JSONResponse(status_code=status_code, content={"detail": detail})


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(psycopg.Error)
    async def _handle_db_error(_: Request, exc: psycopg.Error) -> JSONResponse:
        return db_error_response(exc)

    @app.exception_handler(ServiceError)
    async def _handle_service_error(_: Request, exc: ServiceError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})
