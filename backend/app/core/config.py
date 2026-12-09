from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "MinePass Permit, SIMPER & KIMPER Card API"
    database_url: str = "postgresql+psycopg2://postgres:12345678@localhost:5432/permit_card_app"
    jwt_secret_key: str = "minepass-dev-secret-change-in-prod-2026"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 7
    cors_origins: str = "http://localhost:5179,http://127.0.0.1:5179"
    upload_dir: str = "uploads"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def upload_path(self) -> Path:
        base = Path(__file__).resolve().parents[2]
        return (base / self.upload_dir).resolve()


@lru_cache
def get_settings() -> Settings:
    return Settings()
