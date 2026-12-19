from contextlib import asynccontextmanager
import hmac
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import (
    admin_routes,
    ai_routes,
    auth_routes,
    case_routes,
    document_routes,
    dofe_reference_routes,
)
from app.core.config import get_settings
from app.db.database import ensure_app_schema
from app.core.security import CSRF_COOKIE_NAME, verify_csrf_token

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

    @app.middleware("http")
    async def enforce_csrf(request, call_next):
        if request.url.path.startswith(prefix) and request.method not in {"GET", "HEAD", "OPTIONS"}:
            cookie_token = request.cookies.get(CSRF_COOKIE_NAME, "")
            header_token = request.headers.get("x-csrf-token", "")
            if (
                not cookie_token
                or not header_token
                or not verify_csrf_token(cookie_token)
                or not verify_csrf_token(header_token)
                or not hmac.compare_digest(cookie_token, header_token)
            ):
                return JSONResponse(
                    status_code=403,
                    content={"detail": "The request security check failed. Refresh the page and try again."},
                    headers={"Cache-Control": "no-store"},
                )
        return await call_next(request)

    app.include_router(dofe_reference_routes.router, prefix=prefix)
    app.include_router(auth_routes.router, prefix=prefix)
    app.include_router(case_routes.router, prefix=prefix)
    app.include_router(document_routes.router, prefix=prefix)
    app.include_router(ai_routes.router, prefix=prefix)
    app.include_router(admin_routes.router, prefix=prefix)

    return app


app = create_app()
