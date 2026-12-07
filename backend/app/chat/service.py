"""One chat turn: build the prompt, ask the LLM, and merge its fields safely."""

from collections.abc import Callable
from datetime import date
from typing import Any

from app.chat.llm import LLMError
from app.chat.prompts import build_system_prompt
from app.chat.schemas import MAX_MESSAGE_LENGTH, ChatMessage, ChatTurn, NdaFields

# Takes OpenAI-style messages and returns the parsed structured output.
ChatLLM = Callable[[list[dict[str, str]]], ChatTurn]

MAX_TERM_YEARS = 99


def run_chat(llm: ChatLLM, messages: list[ChatMessage], fields: NdaFields, today: date) -> ChatTurn:
    prompt = [{"role": "system", "content": build_system_prompt(today, fields)}]
    prompt += [m.model_dump() for m in messages]
    turn = llm(prompt)
    reply = turn.reply.strip()
    # The reply is sent back as history on the next turn, so it must pass the
    # same checks as any message, or the conversation could not continue.
    if not reply or len(reply) > MAX_MESSAGE_LENGTH:
        raise LLMError("the LLM reply was empty or too long")
    return ChatTurn(reply=reply, fields=merge_fields(fields, turn.fields))


def merge_fields(current: NdaFields, proposed: NdaFields) -> NdaFields:
    """Apply the LLM's fields on top of the current ones, then tidy the result.

    null from the LLM means "not known", so it never erases a value the user
    already gave; to clear a text field the LLM returns "".
    """
    merged = NdaFields.model_validate(_overlay(current.model_dump(), proposed.model_dump()))
    return _normalize(merged, current)


def _overlay(base: dict[str, Any], top: dict[str, Any]) -> dict[str, Any]:
    out = dict(base)
    for key, value in top.items():
        if isinstance(value, dict):
            out[key] = _overlay(base[key], value)
        elif value is not None:
            out[key] = value
    return out


def _normalize(fields: NdaFields, current: NdaFields) -> NdaFields:
    return fields.model_copy(
        update={
            "effective_date": _iso_date(fields.effective_date) or _iso_date(current.effective_date),
            "mnda_term_years": _term_years(
                fields.mnda_term_type == "expires", fields.mnda_term_years
            ),
            "confidentiality_term_years": _term_years(
                fields.confidentiality_term_type == "years", fields.confidentiality_term_years
            ),
        }
    )


def _iso_date(value: str | None) -> str | None:
    """value as YYYY-MM-DD, or None if it is not a date."""
    try:
        return date.fromisoformat(value).isoformat() if value else None
    except ValueError:
        return None


def _term_years(uses_years: bool, years: int | None) -> int | None:
    """Years only count for a fixed-length term, and must be 1 to MAX_TERM_YEARS."""
    if not uses_years:
        return None
    return min(max(years or 1, 1), MAX_TERM_YEARS)
