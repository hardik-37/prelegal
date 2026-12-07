from app.config import Settings


def test_reads_openrouter_key_without_prefix_and_hides_it(monkeypatch, tmp_path):
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-test-123")

    settings = Settings(_env_file=None)

    assert settings.openrouter_api_key.get_secret_value() == "sk-test-123"
    assert "sk-test-123" not in repr(settings)


def test_key_is_optional(monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    assert Settings(_env_file=None).openrouter_api_key is None
