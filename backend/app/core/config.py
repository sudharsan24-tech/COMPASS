"""Application settings loaded from environment and .env."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Repository root: this file is backend/app/core/config.py
ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT / ".env"), env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "COMPASS"
    environment: str = "development"
    api_prefix: str = "/api/v1"

    database_url: str = "sqlite:///./data/compass.db"
    secret_key: str = "change-me-in-production-please-use-a-long-random-secret-key"
    access_token_expire_minutes: int = 720

    minilm_path: str = "./models/minilm"
    embedding_device: str = "cpu"
    embedding_batch_size: int = 32

    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen3:4b"
    ollama_timeout_seconds: int = 120
    ollama_max_concurrency: int = 2

    opportunity_sync_enabled: bool = True
    opportunity_sync_interval_minutes: int = 30
    opportunity_sync_on_startup: bool = True
    greenhouse_boards: str = "stripe,vercel,figma"
    run_scheduler_in_api: bool = True

    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"
    max_upload_mb: int = 8

    @field_validator("database_url")
    @classmethod
    def _resolve_sqlite_path(cls, value: str) -> str:
        """Resolve relative SQLite files against the repository root."""
        prefix = "sqlite:///"
        if not value.startswith(prefix):
            return value
        raw = value[len(prefix) :]
        if raw in ("", ":memory:") or Path(raw).is_absolute():
            return value
        path = (ROOT / raw).resolve()
        path.parent.mkdir(parents=True, exist_ok=True)
        return prefix + path.as_posix()

    # --- derived helpers -------------------------------------------------
    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith("postgresql")

    @property
    def cors_origin_list(self) -> List[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]

    @property
    def greenhouse_board_list(self) -> List[str]:
        return [item.strip() for item in self.greenhouse_boards.split(",") if item.strip()]

    @property
    def minilm_dir(self) -> Path:
        path = Path(self.minilm_path)
        return path if path.is_absolute() else (ROOT / path).resolve()

    @property
    def data_dir(self) -> Path:
        return ROOT / "data"

    @property
    def knowledge_dir(self) -> Path:
        return self.data_dir / "knowledge"

    @property
    def uploads_dir(self) -> Path:
        path = self.data_dir / "uploads"
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
