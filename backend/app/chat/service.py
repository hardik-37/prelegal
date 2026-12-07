"""One chat turn: build the prompt, ask the LLM, and merge its fields safely."""

from collections.abc import Callable
from datetime import date
from typing import Any

from pydantic import BaseModel

from app.chat.llm import LLMError
from app.chat.prompts import build_system_prompt
from app.chat.schemas import MAX_MESSAGE_LENGTH, ChatMessage, ChatResponse
from app.documents.models import fields_model, turn_model
from app.documents.registry import DocumentDef

# Takes OpenAI-style messages and the response model; returns the parsed output.
ChatLLM = Callable[[list[dict[str, str]], type[BaseModel]], BaseModel]

MAX_TERM_YEARS = 99


def run_chat(
    llm: ChatLLM,
    doc: DocumentDef,
    messages: list[ChatMessage],
    fields: BaseModel,
    today: date,
) -> ChatResponse:
    prompt = [{"role": "system", "content": build_system_prompt(today, doc, fields)}]
    prompt += [m.model_dump() for m in messages]
    turn: Any = llm(prompt, turn_model(doc.id))
    reply = turn.reply.strip()
    # The reply is sent back as history on the next turn, so it must pass the
    # same checks as any message, or the conversation could not continue.
    if not reply or len(reply) > MAX_MESSAGE_LENGTH:
        raise LLMError("the LLM reply was empty or too long")
    merged = merge_fields(doc, fields, turn.fields)
    suggested = turn.suggestedDocument if turn.suggestedDocument != doc.id else None
    return ChatResponse(
        reply=reply,
        document_id=doc.id,
        fields=merged.model_dump(by_alias=True),
        suggested_document=suggested,
    )


def merge_fields(doc: DocumentDef, current: BaseModel, proposed: BaseModel) -> BaseModel:
    """Apply the LLM's fields on top of the current ones, then tidy the result.

    null from the LLM means "not known", so it never erases a value the user
    already gave; to clear a text value the LLM returns "".
    """
    now = current.model_dump(by_alias=True)
    merged = _overlay(now, proposed.model_dump(by_alias=True))
    values = merged["values"]
    for field in doc.fields:
        if field.kind == "date":
            values[field.key] = _iso_date(values[field.key]) or _iso_date(now["values"][field.key])
        if field.takes_years:
            chosen = next((o for o in field.options if o.value == values[field.key]), None)
            uses_years = chosen is not None and chosen.takes_years
            values[field.years_key] = _term_years(uses_years, values[field.years_key])
    return fields_model(doc.id).model_validate(merged)


def _overlay(base: dict[str, Any], top: dict[str, Any]) -> dict[str, Any]:
    out = dict(base)
    for key, value in top.items():
        if isinstance(value, dict):
            out[key] = _overlay(base[key], value)
        elif value is not None:
            out[key] = value
    return out


def _iso_date(value: str | None) -> str | None:
    """value as YYYY-MM-DD, or None if it is not a date."""
    try:
        return date.fromisoformat(value).isoformat() if value else None
    except ValueError:
        return None


def _term_years(uses_years: bool, years: int | None) -> int | None:
    """Years only count for an option that takes them, and must be 1 to MAX_TERM_YEARS."""
    if not uses_years:
        return None
    return min(max(years or 1, 1), MAX_TERM_YEARS)
