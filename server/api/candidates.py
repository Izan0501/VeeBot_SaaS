"""Candidatos: ingesta de CVs, listado, detalle, borrado, exportación y datos de demostración.

La ingesta es el flujo crítico ([[Pipeline_Vectorial]]): Storage primero y una sola transacción después,
para que no queden candidatos sin archivo ni archivos sin candidato.
"""
import asyncio
import csv
import hashlib
import io
import logging
import re
import uuid
from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse

from core.auth import get_auth
from core.context import AuthContext, TenantContext
from core.db import set_stage_reason, system_tx, user_tx
from core.tenancy import get_tenant, require_writer
from domain import compat
from domain.chunking import chunk_text
from domain.pdf import EXTRACTION_METHOD, extract_text, looks_like_pdf
from domain.scoring import ScoringRules
from integrations.storage import StorageClient
from repositories import analyses, candidates as repo, queues, tenancy
from repositories.prompts import get_active_prompt
from repositories.quota import consume_quota

from api.deps import get_storage, get_tokenizer

logger = logging.getLogger("veebot.candidates")
router = APIRouter(tags=["Candidates"])

CVS_BUCKET = "cvs"
MAX_PDF_BYTES = 10 * 1024 * 1024  # igual que el límite del bucket (Storage_Buckets_y_Politicas)
INGEST_CONCURRENCY = 8  # CVs en vuelo a la vez: acota las conexiones del pool y las subidas a Storage
EMAIL_PATTERN = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}")
QUOTA_DETAIL = "Premium Feature"

DEMO_CANDIDATES = [
    ("Sofía Rodriguez", "Frontend Developer", 92, ["React", "TypeScript", "Tailwind", "Figma", "Redux"],
     "Candidata excepcional con 6 años en React y Next.js. Ha liderado equipos y tiene experiencia en arquitecturas escalables."),
    ("Marcos Pérez", "Backend Developer", 85, ["Python", "Django", "PostgreSQL", "Docker", "AWS"],
     "Sólido perfil Python/Django. Buena base de algoritmos, aunque le falta un poco de experiencia en microservicios."),
    ("Lucía Mendez", "Data Scientist", 74, ["Python", "Pandas", "Scikit-Learn", "R", "SQL"],
     "Perfil académico fuerte (PhD), pero poca experiencia en producción real. Ideal para roles de investigación."),
    ("Juan Lopez", "Full Stack Dev", 45, ["HTML", "CSS", "Javascript", "Git"],
     "Recién graduado de Bootcamp. Tiene los conceptos básicos pero el CV es muy genérico y carece de proyectos complejos."),
    ("Carlos Ruiz", "DevOps", 88, ["Kubernetes", "Terraform", "Jenkins", "Azure", "Linux"],
     "Experto en Kubernetes y CI/CD. Perfil muy técnico y directo al grano. Muy valioso para infraestructura."),
]


def _candidate_name(filename: str) -> str:
    base = re.sub(r"\.pdf$", "", filename or "candidato", flags=re.IGNORECASE)
    return (base.replace("_", " ").strip().title() or "Candidato")[:200]


def _first_email(text: str) -> str | None:
    encontrado = EMAIL_PATTERN.search(text)
    return encontrado.group(0) if encontrado else None


async def _ingest_one(
    file: UploadFile, *, auth: AuthContext, tenant: TenantContext, storage: StorageClient, tokenizer: Any
) -> dict[str, Any]:
    contenido = await file.read()
    if not contenido or not looks_like_pdf(contenido):
        return {"file": file.filename, "status": "error", "msg": "El archivo no es un PDF válido."}
    if len(contenido) > MAX_PDF_BYTES:
        return {"file": file.filename, "status": "error", "msg": "El PDF supera los 10 MB."}

    sha256 = await asyncio.to_thread(lambda: hashlib.sha256(contenido).hexdigest())
    async with user_tx(auth) as conn:
        existente = await repo.find_by_sha256(conn, tenant.tenant_id, sha256)
    if existente:
        return {
            "id": existente["id"], "name": existente["full_name"],
            "status": compat.PENDING_STATUS, "duplicate": True,
        }

    async with system_tx(auth) as conn:
        if not await consume_quota(conn, tenant.tenant_id, "cv_uploads"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, QUOTA_DETAIL)

    candidate_id, document_id = str(uuid.uuid4()), str(uuid.uuid4())
    storage_path = f"{tenant.tenant_id}/{candidate_id}/{document_id}.pdf"
    # pypdf es CPU puro y bloquea el event loop: con 100 CVs congelaba toda la API
    extraccion = await asyncio.to_thread(extract_text, contenido)
    nombre = _candidate_name(file.filename or "")

    await storage.upload(CVS_BUCKET, storage_path, contenido, "application/pdf")
    try:
        # El tokenizer también es CPU puro
        trozos = await asyncio.to_thread(chunk_text, extraccion.text, tokenizer) if extraccion.ok else []
        async with system_tx(auth) as conn:
            await repo.insert_candidate(
                conn, candidate_id=candidate_id, tenant_id=tenant.tenant_id, full_name=nombre,
                email=_first_email(extraccion.text) if extraccion.ok else None,
            )
            await repo.insert_document(
                conn, document_id=document_id, tenant_id=tenant.tenant_id, candidate_id=candidate_id,
                storage_path=storage_path, original_filename=file.filename or f"{candidate_id}.pdf",
                size_bytes=len(contenido), sha256=sha256,
                processing_status="extracted" if extraccion.ok else "extraction_failed",
                extracted_text=extraccion.text or None,
                extraction_method=EXTRACTION_METHOD if extraccion.ok else None,
            )
            if trozos:
                vector_index_id = await repo.active_vector_index(conn)
                chunk_ids = await repo.insert_chunks(
                    conn, tenant_id=tenant.tenant_id, candidate_id=candidate_id, document_id=document_id,
                    vector_index_id=vector_index_id, chunks=trozos,
                )
                await queues.send(conn, queues.VECTOR_SYNC, {
                    "op": "upsert", "tenant_id": tenant.tenant_id, "chunk_ids": chunk_ids,
                })
            if extraccion.ok:
                await queues.send(conn, queues.AI_SCORING, {
                    "tenant_id": tenant.tenant_id, "candidate_id": candidate_id, "document_id": document_id,
                })
    except Exception:
        # El objeto quedaría huérfano: no hay trigger que lo limpie si nunca existió el documento
        try:
            await storage.remove(CVS_BUCKET, [storage_path])
        except Exception:
            logger.exception("No se pudo borrar el objeto tras fallar la ingesta")
        raise
    return {"id": candidate_id, "name": nombre, "status": compat.PENDING_STATUS, "duplicate": False}


@router.post("/upload")
async def upload_cvs(
    files: list[UploadFile] = File(...),
    tenant: TenantContext = Depends(require_writer),
    auth: AuthContext = Depends(get_auth),
    storage: StorageClient = Depends(get_storage),
    tokenizer: Any = Depends(get_tokenizer),
) -> dict[str, Any]:
    """El análisis ya no lo hace el navegador: lo encola `ai_scoring` (H04, ADR-05)."""
    if not files:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No se enviaron archivos.")

    # Concurrencia acotada: el cuello de botella es Storage y Postgres, no la CPU.
    # En serie, 100 CVs tardaban minutos con la API bloqueada.
    limite = asyncio.Semaphore(INGEST_CONCURRENCY)

    async def ingerir(file: UploadFile) -> dict[str, Any]:
        async with limite:
            return await _ingest_one(file, auth=auth, tenant=tenant, storage=storage, tokenizer=tokenizer)

    resultados = await asyncio.gather(*(ingerir(file) for file in files), return_exceptions=True)

    creados: list[dict[str, Any]] = []
    errores: list[dict[str, Any]] = []
    for file, resultado in zip(files, resultados, strict=True):
        if isinstance(resultado, HTTPException):
            raise resultado  # cuota agotada: corta todo el lote
        if isinstance(resultado, BaseException):
            logger.exception("Falló la ingesta de %s", file.filename, exc_info=resultado)
            errores.append({"file": file.filename, "status": "error", "msg": type(resultado).__name__})
        elif resultado.get("status") == "error":
            errores.append(resultado)
        else:
            creados.append(resultado)

    if not creados and errores:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, f"Todos los archivos fallaron. Primer error: {errores[0]['msg']}"
        )
    return {
        "status": "success",
        "message": f"Se procesaron {len(creados)}/{len(files)} CVs. El análisis se ejecuta en segundo plano.",
        "candidates": creados,
        "errors": errores,
    }


@router.get("/candidates")
async def list_candidates(
    tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> list[dict[str, Any]]:
    async with user_tx(auth) as conn:
        filas = await repo.list_for_tenant(conn, tenant.tenant_id)
    return [compat.candidate_list_item(fila) for fila in filas]


@router.get("/candidates/{candidate_id}")
async def candidate_detail(
    candidate_id: str, tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> dict[str, Any]:
    async with user_tx(auth) as conn:
        fila = await repo.detail(conn, tenant.tenant_id, candidate_id)
    if fila is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Candidato no encontrado")
    return compat.candidate_detail(fila)


@router.delete("/candidates/{candidate_id}")
async def delete_candidate(
    candidate_id: str, tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> dict[str, str]:
    """Los triggers encolan la limpieza de Pinecone y de Storage ([[Colas_pgmq]])."""
    async with user_tx(auth) as conn:
        borrado = await repo.delete_one(conn, tenant.tenant_id, candidate_id)
    if not borrado:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Candidato no encontrado")
    return {"status": "success", "message": "Candidato y su historial eliminados"}


@router.delete("/candidates")
async def delete_all_candidates(
    tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> dict[str, str]:
    async with user_tx(auth) as conn:
        borrados = await repo.delete_all(conn, tenant.tenant_id)
    return {"status": "success", "message": f"Se eliminaron {borrados} candidatos y su historial."}


@router.get("/export-csv")
async def export_csv(
    tenant: TenantContext = Depends(get_tenant), auth: AuthContext = Depends(get_auth)
) -> StreamingResponse:
    async with user_tx(auth) as conn:
        filas = await repo.list_for_tenant(conn, tenant.tenant_id)
    if not filas:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No hay datos para exportar")

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["ID", "Nombre", "Rol Detectado", "Puntaje (0-100)", "Estado", "Fecha Subida", "Skills"])
    for fila in filas:
        item = compat.candidate_list_item(fila)
        writer.writerow([
            item["id"], item["name"], item["role"], item["score"], item["status"], item["date"],
            ", ".join(item["skills"]),
        ])
    # utf-8-sig para que Excel abra bien los acentos
    contenido = io.BytesIO(buffer.getvalue().encode("utf-8-sig"))
    filename = f"veebot_candidates_{datetime.now().strftime('%Y%m%d')}.csv"
    return StreamingResponse(
        contenido, media_type="text/csv", headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.post("/seed")
async def seed_demo_data(
    tenant: TenantContext = Depends(require_writer), auth: AuthContext = Depends(get_auth)
) -> dict[str, str]:
    """Candidatos `demo_seed` con su análisis, aplicando el umbral del tenant ([[Flujo_Scoring]])."""
    async with system_tx(auth) as conn:
        settings = await tenancy.settings(conn, tenant.tenant_id)
        if settings is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No se encontró la configuración del tenant.")
        reglas = ScoringRules(
            min_score_threshold=settings["min_score_threshold"],
            medium_band_width=settings["medium_band_width"],
            auto_reject_enabled=settings["auto_reject_enabled"],
        )
        plantilla = await get_active_prompt(conn, "cv_scoring")
        for nombre, rol, score, skills, resumen in DEMO_CANDIDATES:
            candidate_id = str(uuid.uuid4())
            fit_tier = reglas.fit_tier(score)
            auto_rejected = reglas.auto_rejected(fit_tier)
            await repo.insert_candidate(
                conn, candidate_id=candidate_id, tenant_id=tenant.tenant_id, full_name=nombre, source="demo_seed"
            )
            analysis_id = await analyses.insert_analysis(
                conn, tenant_id=tenant.tenant_id, candidate_id=candidate_id, prompt_template_id=plantilla.id,
                inferred_role=rol, score=score, summary=resumen, fit_tier=fit_tier,
                threshold_snapshot=reglas.min_score_threshold, auto_rejected=auto_rejected,
                raw_response={"source": "demo_seed"},
            )
            await analyses.replace_skills(
                conn, tenant_id=tenant.tenant_id, candidate_id=candidate_id, analysis_id=analysis_id, skills=skills
            )
            if auto_rejected:
                await set_stage_reason(conn, "auto_reject")
                await conn.execute(
                    "update public.candidates set pipeline_stage = 'auto_rejected' where tenant_id = %s and id = %s",
                    (tenant.tenant_id, candidate_id),
                )
    return {"message": "Datos de demostración cargados aplicando tus reglas."}
