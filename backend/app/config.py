from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """App settings, read from PRELEGAL_* environment variables.

    The OpenRouter key is the exception: it is read from OPENROUTER_API_KEY, the
    name the repo's .env file uses. Outside Docker that file is read directly; in
    Docker it is passed with --env-file. Without a key the app still starts, and
    /api/chat answers 503.
    """

    model_config = SettingsConfigDict(
        env_prefix="PRELEGAL_",
        env_file=REPO_ROOT / ".env",
        extra="ignore",
        populate_by_name=True,
    )

    db_path: Path = REPO_ROOT / "backend" / "data" / "prelegal.db"
    static_dir: Path = REPO_ROOT / "frontend" / "out"

    openrouter_api_key: SecretStr | None = Field(
        default=None, validation_alias="OPENROUTER_API_KEY"
    )
    chat_model: str = "openrouter/openai/gpt-oss-120b"
    chat_timeout_seconds: float = 60

    # Chat turns allowed per hour, per client IP and for all clients together.
    chat_limit_per_client: int = Field(default=30, ge=1)
    chat_limit_total: int = Field(default=300, ge=1)
    # Behind a proxy (Vercel, Render) the client IP is the first X-Forwarded-For
    # entry. Only turn this on behind a proxy that sets the header.
    trust_forwarded_for: bool = False


@lru_cache
def get_settings() -> Settings:
    return Settings()
