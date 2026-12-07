from types import SimpleNamespace

import litellm
import pytest

from app.chat.llm import LiteLLMChat, LLMError
from app.chat.schemas import ChatTurn
from tests.chat_fixtures import nda_fields

MESSAGES = [{"role": "user", "content": "Hi"}]


def fake_response(content: str | None):
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))])


@pytest.fixture
def completion(monkeypatch):
    calls = []
    result = {"content": ChatTurn(reply="Hi!", fields=nda_fields()).model_dump_json(by_alias=True)}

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
    turn = make_llm()(MESSAGES)

    assert turn.reply == "Hi!"
    [kwargs] = completion.calls
    # The project's LLM requirements: gpt-oss-120b on Cerebras, structured output.
    assert kwargs["model"] == "openrouter/openai/gpt-oss-120b"
    assert kwargs["extra_body"] == {"provider": {"order": ["cerebras"]}}
    assert kwargs["response_format"] is ChatTurn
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
        make_llm()(MESSAGES)


def test_structured_output_schema_is_strict():
    """Strict JSON Schema: every property required, no extra properties, no defaults."""
    schema = ChatTurn.model_json_schema()
    objects = [schema, *schema["$defs"].values()]
    for obj in objects:
        assert obj["additionalProperties"] is False
        assert set(obj["required"]) == set(obj["properties"])
        assert all("default" not in prop for prop in obj["properties"].values())
