"""
Ilova sozlamalari.

Barcha qiymatlar `.env` faylidan yoki muhit o'zgaruvchilaridan o'qiladi.
DATABASE_URL `sqlite+aiosqlite://...` yoki `postgresql+asyncpg://...` bo'lishi mumkin —
kod ikkalasida ham bir xil ishlaydi.
"""
from functools import lru_cache
from pathlib import Path

from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_DIR = BACKEND_DIR.parent
FRONTEND_DIR = PROJECT_DIR / "frontend"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # --- Ilova ---
    APP_NAME: str = "Viloyatlararo Taksi: O'zbekiston Yo'llari"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    # --- Ma'lumotlar bazasi ---
    DATABASE_URL: str = f"sqlite+aiosqlite:///{BACKEND_DIR / 'taksi.db'}"

    # --- JWT ---
    JWT_SECRET_KEY: str = "dev-only-secret-change-me"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 kun

    # --- CORS ---
    CORS_ORIGINS: Annotated[list[str], NoDecode] = ["http://localhost:8000", "http://127.0.0.1:8000"]

    # --- Birinchi admin ---
    FIRST_ADMIN_USERNAME: str = "admin"
    FIRST_ADMIN_PASSWORD: str = "Admin12345!"

    # --- O'yin balansi ---
    STARTING_BALANCE: int = 500_000
    GUEST_STARTING_BALANCE: int = 300_000

    # --- To'lov tizimlari ---
    CLICK_SERVICE_ID: str = ""
    CLICK_MERCHANT_ID: str = ""
    CLICK_SECRET_KEY: str = ""
    PAYME_MERCHANT_ID: str = ""
    PAYME_SECRET_KEY: str = ""
    PAYME_TEST_MODE: bool = True

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def split_origins(cls, value):
        """`.env` da vergul bilan yozilgan ro'yxatni list ga aylantiradi."""
        if isinstance(value, str) and not value.strip().startswith("["):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
