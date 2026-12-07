"""Runs the app against the real Next.js export. Skipped until `npm run build` has run."""

import pytest
from fastapi.testclient import TestClient

from app.config import REPO_ROOT, Settings
from app.main import create_app

FRONTEND_OUT = REPO_ROOT / "frontend" / "out"

pytestmark = pytest.mark.skipif(
    not (FRONTEND_OUT / "index.html").is_file(),
    reason="frontend/out not built; run `npm run build` in frontend/",
)


@pytest.fixture
def client(tmp_path):
    settings = Settings(db_path=tmp_path / "prelegal.db", static_dir=FRONTEND_OUT)
    with TestClient(create_app(settings)) as c:
        yield c


def test_real_frontend_pages_and_api(client):
    home = client.get("/")
    assert home.status_code == 200
    assert "Mutual NDA" in home.text

    login = client.get("/login")
    assert login.status_code == 200
    assert "Sign in" in login.text

    assert client.get("/api/health").json() == {"status": "ok", "db": "ok"}
    assert client.get("/does-not-exist/").status_code == 404
