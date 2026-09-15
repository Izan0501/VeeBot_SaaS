"""Pool de Postgres y transacciones con RLS (ADR-13).

- `user_tx(auth)`: rol `authenticated` + claims del JWT verificado. Aplica RLS; sirve para todo lo que
  inicia el usuario y para verificar acceso.
- `system_tx(auth=None)`: rol de conexión (`postgres`, bypassrls). Solo artefactos de IA, colas, cuotas,
  webhooks y purgas, siempre después de verificar el acceso con `user_tx`.

`set_config(..., true)` dura solo la transacción: la conexión vuelve limpia al pool.
"""
import json
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from psycopg import AsyncConnection
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from core.context import AuthContext

_pool: AsyncConnectionPool | None = None


async def open_pool(conninfo: str, *, min_size: int = 1, max_size: int = 10) -> AsyncConnectionPool:
    global _pool
    if _pool is None:
        pool = AsyncConnectionPool(
            conninfo,
            min_size=min_size,
            max_size=max_size,
            open=False,
            check=AsyncConnectionPool.check_connection,
            # autocommit + transaction() explícito; prepare_threshold=None para el pooler de Supavisor
            kwargs={"autocommit": True, "prepare_threshold": None, "row_factory": dict_row},
            name="veebot",
        )
        await pool.open(wait=True, timeout=15)
        _pool = pool
    return _pool


async def close_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


def get_pool() -> AsyncConnectionPool:
    if _pool is None:
        raise RuntimeError("El pool de Postgres no está abierto (llamar a open_pool)")
    return _pool


@asynccontextmanager
async def user_tx(auth: AuthContext) -> AsyncIterator[AsyncConnection]:
    async with get_pool().connection() as conn, conn.transaction():
        await conn.execute(
            "select set_config('role', 'authenticated', true), set_config('request.jwt.claims', %s, true)",
            (json.dumps(auth.claims),),
        )
        yield conn


@asynccontextmanager
async def system_tx(auth: AuthContext | None = None) -> AsyncIterator[AsyncConnection]:
    async with get_pool().connection() as conn, conn.transaction():
        if auth is not None:
            # Solo para que auth.uid() complete autoría y auditoría en los triggers
            await conn.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps(auth.claims),))
        yield conn


async def set_stage_reason(conn: AsyncConnection, reason: str, email_message_id: str | None = None) -> None:
    """Motivo del próximo cambio de `pipeline_stage` en esta transacción (trigger R1)."""
    await conn.execute(
        "select set_config('app.stage_reason', %s, true), set_config('app.stage_email_message_id', %s, true)",
        (reason, email_message_id or ""),
    )
