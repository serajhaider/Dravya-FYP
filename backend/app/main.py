from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import admin, ai, auth, cases, documents, public
from app.core.config import get_settings
from app.core.database import ensure_app_schema

logger = logging.getLogger("dravya")
settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        ensure_app_schema()
        settings.storage_path.mkdir(parents=True, exist_ok=True)
    except Exception as exc:
        # Keep app startable even before PostgreSQL credentials are entered in .env
        logger.warning("Database schema check deferred: %s", exc)
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title="Dravya API",
        description="Explainable foreign employment contract discrepancy and recruitment risk decision-support API.",
        version="1.0.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    prefix = settings.API_V1_PREFIX
    app.include_router(public.router, prefix=prefix)
    app.include_router(auth.router, prefix=prefix)
    app.include_router(cases.router, prefix=prefix)
    app.include_router(documents.router, prefix=prefix)
    app.include_router(ai.router, prefix=prefix)
    app.include_router(admin.router, prefix=prefix)

    return app


app = create_app()
