from types import SimpleNamespace

import litellm
import pytest

from app.chat.llm import LiteLLMChat, LLMError
from app.documents.models import turn_model
from app.documents.registry import document_ids
from tests.chat_fixtures import NDA, turn

MESSAGES = [{"role": "user", "content": "Hi"}]


def fake_response(content: str | None):
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))])


@pytest.fixture
def completion(monkeypatch):
    calls = []
    result = {"content": turn(NDA, reply="Hi!").model_dump_json()}

    def fake(**kwargs):
        calls.append(kwargs)
        if isinstance(result["content"], Exception):
            raise result["content"]
        return fake_response(result["content"])

    monkeypatch.setattr(litellm, "completion", fake)
    return SimpleNamespace(calls=calls, result=result)


def make_llm() -> LiteLLMChat:
    return LiteLLMChat(api_key="test-key", model="openrouter/openai/gpt-oss-120b", timeout=5)


def test_calls_cerebras_with_structured_output(completion):
    result = make_llm()(MESSAGES, turn_model(NDA))

    assert result.reply == "Hi!"
    [kwargs] = completion.calls
    # The project's LLM requirements: gpt-oss-120b on Cerebras, structured output.
    assert kwargs["model"] == "openrouter/openai/gpt-oss-120b"
    assert kwargs["extra_body"] == {"provider": {"order": ["cerebras"]}}
    assert kwargs["response_format"] is turn_model(NDA)
    assert kwargs["reasoning_effort"] == "low"
    assert kwargs["messages"] == MESSAGES
    assert kwargs["api_key"] == "test-key"


@pytest.mark.parametrize(
    "content",
    [None, "", "not json", '{"reply": "missing fields"}', RuntimeError("network down")],
)
def test_bad_responses_and_errors_become_llm_errors(completion, content):
    completion.result["content"] = content
    with pytest.raises(LLMError):
        make_llm()(MESSAGES, turn_model(NDA))


@pytest.mark.parametrize("document_id", document_ids())
def test_structured_output_schemas_are_strict(document_id):
    """Strict JSON Schema: every property required, no extra properties, no defaults."""
    schema = turn_model(document_id).model_json_schema()
    objects = [schema, *schema["$defs"].values()]
    for obj in objects:
        assert obj["additionalProperties"] is False
        assert set(obj["required"]) == set(obj["properties"])
        assert all("default" not in prop for prop in obj["properties"].values())
