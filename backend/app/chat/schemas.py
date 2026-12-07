"""Request and response models for /api/chat.

The document fields themselves are validated against the per-document models
in app.documents.models, since their shape depends on the document.
"""

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel

# Request limits. Messages allow for long assistant replies; the frontend caps
# what the user types at 4000 characters.
MAX_MESSAGE_LENGTH = 8000
MAX_MESSAGES = 100
# Each document field goes into the system prompt, so keep it to a sensible size.
MAX_FIELD_LENGTH = 2000


class _Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")


class ChatMessage(_Model):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_MESSAGE_LENGTH)


class ChatRequest(_Model):
    document_id: str = "mutual-nda"
    messages: list[ChatMessage] = Field(min_length=1, max_length=MAX_MESSAGES)
    fields: dict[str, Any]

    @model_validator(mode="after")
    def _ends_with_user(self) -> "ChatRequest":
        if self.messages[-1].role != "user":
            raise ValueError("the last message must be from the user")
        return self


class ChatResponse(_Model):
    reply: str
    document_id: str
    fields: dict[str, Any]
    suggested_document: str | None
