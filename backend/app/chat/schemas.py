"""Request, response and LLM output models for the Mutual NDA chat.

NdaFields is both the wire format and the LLM's structured output, so it is
shaped for strict JSON Schema: every property is required, "unknown" is null,
and the frontend's term unions are flattened into a type plus nullable years.
Field names are camelCase on the wire to match the frontend.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator
from pydantic.alias_generators import to_camel


class _Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")


class Party(_Model):
    name: str | None
    title: str | None
    company: str | None
    notice_address: str | None = Field(description="Email or postal address for notices")


class NdaFields(_Model):
    purpose: str | None = Field(description="How Confidential Information may be used")
    effective_date: str | None = Field(description="ISO date, YYYY-MM-DD")
    mnda_term_type: Literal["expires", "untilTerminated"] | None
    mnda_term_years: int | None = Field(description="Only used when mndaTermType is expires")
    confidentiality_term_type: Literal["years", "perpetuity"] | None
    confidentiality_term_years: int | None = Field(
        description="Only used when confidentialityTermType is years"
    )
    governing_law: str | None = Field(description="State or country whose laws apply")
    jurisdiction: str | None = Field(description="City or county and state of the courts")
    modifications: str | None = Field(description='Changes to the Standard Terms; "" for none')
    party1: Party
    party2: Party


# Request limits. Messages allow for long assistant replies; the frontend caps
# what the user types at 4000 characters.
MAX_MESSAGE_LENGTH = 8000
MAX_MESSAGES = 100
# Applied to the incoming fields only, not to NdaFields itself: there it would
# also constrain the LLM's output schema.
MAX_FIELD_LENGTH = 2000


class ChatMessage(_Model):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_MESSAGE_LENGTH)


class ChatRequest(_Model):
    messages: list[ChatMessage] = Field(min_length=1, max_length=MAX_MESSAGES)
    fields: NdaFields

    @model_validator(mode="after")
    def _check(self) -> "ChatRequest":
        if self.messages[-1].role != "user":
            raise ValueError("the last message must be from the user")
        # The fields go into the system prompt, so keep them to a sensible size.
        if any(len(text) > MAX_FIELD_LENGTH for text in _strings(self.fields.model_dump())):
            raise ValueError(f"NDA fields must be at most {MAX_FIELD_LENGTH} characters")
        return self


def _strings(data: dict) -> list[str]:
    out: list[str] = []
    for value in data.values():
        if isinstance(value, dict):
            out += _strings(value)
        elif isinstance(value, str):
            out.append(value)
    return out


class ChatTurn(_Model):
    """The LLM's structured output, and the /api/chat response body."""

    reply: str = Field(description="Your message to the user, plain text")
    fields: NdaFields = Field(description="The complete, updated NDA fields")
