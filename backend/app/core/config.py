import re
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        hide_input_in_errors=True,
    )

    APP_NAME: str = "Dravya"
    APP_ENV: str = "development"
    APP_DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

    SECRET_KEY: str = "dravya-dev-secret-key-change-in-production-32chars"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    REFRESH_TOKEN_EXPIRE_MINUTES: int = 10080

    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/dravya"
    DOFE_READONLY_DATABASE_URL: str = ""
    APP_DB_SCHEMA: str = "dravya"

    FRONTEND_URL: str = "http://localhost:5173"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    STORAGE_DIR: str = str(BASE_DIR / "storage" / "private_documents")
    MAX_UPLOAD_SIZE_MB: int = 15

    AI_PROVIDER: str = "gemini"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"
    OPENAI_BASE_URL: str = "https://api.openai.com/v1"
    AI_RATE_LIMIT_PER_MINUTE: int = 15

    TESSERACT_CMD: str = ""

    GOOGLE_CLIENT_ID: str = ""
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "noreply@dravya.local"
    SMTP_USE_SSL: bool = False
    SMTP_USE_STARTTLS: bool = True
    MAX_PROFILE_PHOTO_SIZE_MB: int = 5

    @model_validator(mode="after")
    def validate_production_secrets(self):
        if self.APP_ENV.strip().casefold() in {"production", "prod"}:
            key = self.SECRET_KEY
            normalized = re.sub(r"[^a-z0-9]", "", key.casefold())
            if (
                key != key.strip() or len(key) < 32 or len(set(key)) < 8
                or normalized.startswith(("dravyadev", "example", "placeholder"))
                or any(label in normalized for label in ("changethis", "changeme", "replaceme"))
            ):
                raise ValueError("Production requires an independently generated signing key.")
            if self.APP_DEBUG:
                raise ValueError("APP_DEBUG must be false in production.")
        return self

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def storage_path(self) -> Path:
        p = Path(self.STORAGE_DIR)
        if not p.is_absolute():
            p = BASE_DIR / p
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    @property
    def effective_dofe_db_url(self) -> str:
        return self.DOFE_READONLY_DATABASE_URL.strip() or self.DATABASE_URL


@lru_cache()
def get_settings() -> Settings:
    return Settings()
