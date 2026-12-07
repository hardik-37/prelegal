from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """App settings, read from PRELEGAL_* environment variables.

    Other variables in the environment (such as OPENROUTER_API_KEY) are ignored here.
    """

    model_config = SettingsConfigDict(env_prefix="PRELEGAL_", extra="ignore")

    db_path: Path = REPO_ROOT / "backend" / "data" / "prelegal.db"
    static_dir: Path = REPO_ROOT / "frontend" / "out"


@lru_cache
def get_settings() -> Settings:
    return Settings()
