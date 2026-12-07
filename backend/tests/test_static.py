from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_serves_home_page(client):
    response = client.get("/")
    assert response.status_code == 200
    assert "home" in response.text


def test_serves_login_page_with_and_without_trailing_slash(client):
    assert "login" in client.get("/login/").text

    redirect = client.get("/login", follow_redirects=False)
    assert redirect.status_code == 307
    assert redirect.headers["location"].endswith("/login/")

    followed = client.get("/login")
    assert followed.status_code == 200
    assert "login" in followed.text


def test_serves_static_assets(client):
    response = client.get("/_next/static/app.js")
    assert response.status_code == 200
    assert "console.log" in response.text


def test_unknown_page_gets_the_404_page(client):
    response = client.get("/no-such-page/")
    assert response.status_code == 404
    assert "missing" in response.text


def test_unknown_api_path_gets_json_404(client):
    for method in ("get", "post", "delete"):
        response = getattr(client, method)("/api/no-such-thing")
        assert response.status_code == 404
        assert response.json() == {"detail": "Not Found"}


def test_does_not_serve_files_outside_the_static_folder(client):
    for path in ("/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt"):
        response = client.get(path)
        assert "do not serve" not in response.text


def test_api_works_without_a_frontend_build(tmp_path):
    settings = Settings(db_path=tmp_path / "t.db", static_dir=tmp_path / "missing")
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/health").status_code == 200
        assert client.get("/").status_code == 404
