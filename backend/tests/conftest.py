from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


@pytest.fixture
def static_dir(tmp_path: Path) -> Path:
    """A minimal stand-in for the Next.js static export (trailingSlash: true layout)."""
    out = tmp_path / "out"
    (out / "login").mkdir(parents=True)
    (out / "_next" / "static").mkdir(parents=True)
    (out / "index.html").write_text("<html>home</html>")
    (out / "login" / "index.html").write_text("<html>login</html>")
    (out / "404.html").write_text("<html>missing</html>")
    (out / "_next" / "static" / "app.js").write_text("console.log('hi')")
    (tmp_path / "secret.txt").write_text("do not serve")
    return out


@pytest.fixture
def settings(tmp_path: Path, static_dir: Path) -> Settings:
    # No OpenRouter key, whatever the environment or .env holds: tests never call the LLM.
    return Settings(
        db_path=tmp_path / "data" / "test.db", static_dir=static_dir, openrouter_api_key=None
    )


@pytest.fixture
def client(settings: Settings):
    # The `with` block runs the app lifespan, which creates the database.
    with TestClient(create_app(settings)) as c:
        yield c
