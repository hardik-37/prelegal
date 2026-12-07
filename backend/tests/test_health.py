def test_health_reports_ok(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "db": "ok"}


def test_health_reports_unavailable_when_schema_is_missing(client, settings):
    # Replace the database with an empty file: connecting works, but the tables are gone.
    settings.db_path.unlink()
    settings.db_path.touch()

    response = client.get("/api/health")
    assert response.status_code == 503
    assert response.json() == {"status": "error", "db": "unavailable"}
