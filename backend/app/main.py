"""COMPASS API application."""

from __future__ import annotations

import logging
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .core.config import settings
from .db.base import init_db
from .jobs.scheduler import start_scheduler, stop_scheduler

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("compass")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    start_scheduler()
    logger.info("COMPASS API ready (environment=%s)", settings.environment)
    yield
    stop_scheduler()


app = FastAPI(
    title="COMPASS API",
    description="Student industry roadmap: curriculum, competencies, careers, opportunities.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
)


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):  # pragma: no cover
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected error occurred. The request id is in the response header."},
    )


from .api.routes import academics, auth, career, catalog, institution, students  # noqa: E402

for api_router in (auth.router, catalog.router, students.router, academics.router, career.router, institution.router):
    app.include_router(api_router, prefix=settings.api_prefix)


@app.get("/")
def root():
    return {
        "name": "COMPASS",
        "tagline": "From Education to Industry.",
        "team": "Forward Praxis",
        "docs": "/docs",
        "api": settings.api_prefix,
    }
