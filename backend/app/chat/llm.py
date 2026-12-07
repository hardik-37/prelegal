"""The only module that talks to the LLM: LiteLLM via OpenRouter, served by Cerebras."""

import importlib
import os
import threading

from pydantic import BaseModel

# Use LiteLLM's bundled model price list instead of downloading it at import time.
os.environ.setdefault("LITELLM_LOCAL_MODEL_COST_MAP", "True")

EXTRA_BODY = {"provider": {"order": ["cerebras"]}}


def warm_up() -> None:
    """Import litellm in the background, so the first chat message is not slowed by it.

    The import takes seconds. Health checks and pages are served meanwhile; a chat
    request that arrives early simply waits for the import to finish.
    """
    threading.Thread(target=importlib.import_module, args=("litellm",), daemon=True).start()


class LLMError(Exception):
    """The LLM call failed or returned something that does not fit the schema."""


class LiteLLMChat:
    """Callable that sends one chat turn and parses the reply into response_model."""

    def __init__(self, api_key: str, model: str, timeout: float) -> None:
        self._api_key = api_key
        self._model = model
        self._timeout = timeout

    def __call__[T: BaseModel](self, messages: list[dict[str, str]], response_model: type[T]) -> T:
        # Imported here: litellm is slow to import and only the chat route needs it.
        import litellm

        try:
            response = litellm.completion(
                model=self._model,
                messages=messages,
                response_format=response_model,
                reasoning_effort="low",
                extra_body=EXTRA_BODY,
                api_key=self._api_key,
                timeout=self._timeout,
            )
            content = response.choices[0].message.content
            if not content:
                raise LLMError("the LLM returned an empty response")
            return response_model.model_validate_json(content)
        except LLMError:
            raise
        except Exception as exc:
            raise LLMError(f"LLM call failed: {type(exc).__name__}") from exc
