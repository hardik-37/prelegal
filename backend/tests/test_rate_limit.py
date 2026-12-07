import pytest
from fastapi.testclient import TestClient

from app.api.chat import get_chat_llm
from app.chat.rate_limit import RateLimiter, retry_after
from app.main import create_app
from tests.chat_fixtures import FakeLLM, fields_dict


class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def test_limits_each_client_within_the_window():
    clock = Clock()
    limiter = RateLimiter(per_client=2, total=100, window=60, clock=clock)

    assert limiter.acquire("a") is None
    clock.now += 10
    assert limiter.acquire("a") is None
    assert limiter.acquire("a") == pytest.approx(50)  # the first turn expires in 50s
    assert limiter.acquire("b") is None  # other clients are unaffected

    clock.now += 50
    assert limiter.acquire("a") is None


def test_total_limit_applies_across_clients():
    clock = Clock()
    limiter = RateLimiter(per_client=5, total=2, window=60, clock=clock)

    assert limiter.acquire("a") is None
    assert limiter.acquire("b") is None
    assert limiter.acquire("c") == pytest.approx(60)


def test_refused_turns_do_not_count_and_idle_clients_are_forgotten():
    clock = Clock()
    limiter = RateLimiter(per_client=1, total=100, window=60, clock=clock)
    limiter.acquire("a")
    for _ in range(5):
        limiter.acquire("a")

    clock.now += 61
    assert limiter.acquire("b") is None
    assert "a" not in limiter._clients
    assert limiter.acquire("a") is None


def test_retry_after_is_whole_seconds_at_least_one():
    assert retry_after(0.2) == "1"
    assert retry_after(41.3) == "42"


def chat_body() -> dict:
    return {
        "documentId": "mutual-nda",
        "messages": [{"role": "user", "content": "Hello"}],
        "fields": fields_dict(),
    }


@pytest.fixture
def make_client(settings):
    clients = []

    def make(**overrides) -> TestClient:
        app = create_app(settings.model_copy(update=overrides))
        app.dependency_overrides[get_chat_llm] = lambda: FakeLLM()
        client = TestClient(app).__enter__()
        clients.append(client)
        return client

    yield make
    for client in clients:
        client.__exit__(None, None, None)


def test_chat_answers_429_with_retry_after_when_over_the_limit(make_client):
    client = make_client(chat_limit_per_client=2)

    assert client.post("/api/chat", json=chat_body()).status_code == 200
    assert client.post("/api/chat", json=chat_body()).status_code == 200
    response = client.post("/api/chat", json=chat_body())

    assert response.status_code == 429
    assert response.json() == {"detail": "Too many messages. Please wait a while and try again."}
    assert 3500 <= int(response.headers["Retry-After"]) <= 3600


def test_invalid_requests_do_not_use_up_the_limit(make_client):
    client = make_client(chat_limit_per_client=1)

    for _ in range(3):
        bad = chat_body() | {"documentId": "employment-contract"}
        assert client.post("/api/chat", json=bad).status_code == 422
    assert client.post("/api/chat", json=chat_body()).status_code == 200


@pytest.mark.parametrize(("trusted", "second_status"), [(True, 200), (False, 429)])
def test_forwarded_for_is_used_only_when_trusted(make_client, trusted, second_status):
    client = make_client(chat_limit_per_client=1, trust_forwarded_for=trusted)

    first = client.post("/api/chat", json=chat_body(), headers={"X-Forwarded-For": "1.1.1.1"})
    second = client.post(
        "/api/chat", json=chat_body(), headers={"X-Forwarded-For": "2.2.2.2, 10.0.0.1"}
    )

    assert first.status_code == 200
    assert second.status_code == second_status
