"""Shared builders for the chat tests."""

from app.chat.schemas import ChatTurn, NdaFields, Party


def party(**values) -> Party:
    return Party(**{"name": None, "title": None, "company": None, "notice_address": None} | values)


def nda_fields(**values) -> NdaFields:
    defaults = {
        "purpose": "Evaluating a partnership.",
        "effective_date": "2026-12-07",
        "mnda_term_type": "expires",
        "mnda_term_years": 1,
        "confidentiality_term_type": "years",
        "confidentiality_term_years": 1,
        "governing_law": None,
        "jurisdiction": None,
        "modifications": None,
        "party1": party(),
        "party2": party(),
    }
    return NdaFields(**defaults | values)


class FakeLLM:
    """Stands in for LiteLLMChat: records the prompt and returns a canned turn."""

    def __init__(self, turn: ChatTurn | None = None, error: Exception | None = None) -> None:
        self.turn = turn or ChatTurn(reply="Who are the parties?", fields=nda_fields())
        self.error = error
        self.calls: list[list[dict[str, str]]] = []

    def __call__(self, messages: list[dict[str, str]]) -> ChatTurn:
        self.calls.append(messages)
        if self.error:
            raise self.error
        return self.turn
