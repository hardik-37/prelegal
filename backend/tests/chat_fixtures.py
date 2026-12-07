"""Shared builders for the chat tests. Everything goes through the real registry models."""

from typing import Any

from pydantic import BaseModel

from app.documents.models import fields_model, turn_model
from app.documents.registry import document_ids, get_document

NDA = "mutual-nda"
CSA = "cloud-service-agreement"


def party(**values: str | None) -> dict[str, str | None]:
    return {"name": None, "title": None, "company": None, "noticeAddress": None} | values


def fields_dict(document_id: str = NDA, parties: dict | None = None, **values: Any) -> dict:
    """A complete fields payload: registry defaults, overridden by `values` and `parties`."""
    doc = get_document(document_id)
    base: dict[str, Any] = {}
    for f in doc.fields:
        base[f.key] = f.default
        if f.takes_years:
            base[f.years_key] = f.default_years
    if document_id == NDA:
        base["effectiveDate"] = "2026-12-07"
    all_parties = {r.key: party() for r in doc.roles} | (parties or {})
    return {"values": base | values, "parties": all_parties}


def fields(document_id: str = NDA, parties: dict | None = None, **values: Any) -> BaseModel:
    return fields_model(document_id).model_validate(fields_dict(document_id, parties, **values))


def unknown_fields(document_id: str = NDA, parties: dict | None = None, **values: Any) -> dict:
    """Fields as the LLM returns them when it learned nothing: all null."""
    doc = get_document(document_id)
    nulls = {k: None for k in fields_dict(document_id)["values"]}
    all_parties = {r.key: party() for r in doc.roles} | (parties or {})
    return {"values": nulls | values, "parties": all_parties}


def turn(
    document_id: str = NDA,
    reply: str = "Who are the parties?",
    suggested: str | None = None,
    fields: dict | None = None,
) -> BaseModel:
    return turn_model(document_id).model_validate(
        {
            "reply": reply,
            "suggestedDocument": suggested,
            "fields": fields or unknown_fields(document_id),
        }
    )


class FakeLLM:
    """Stands in for LiteLLMChat: records the call and returns a canned turn.

    Without a canned result it answers for whichever document it was asked about.
    """

    def __init__(self, result: BaseModel | None = None, error: Exception | None = None) -> None:
        self.result = result
        self.error = error
        self.calls: list[tuple[list[dict[str, str]], type[BaseModel]]] = []

    def __call__(self, messages: list[dict[str, str]], response_model: type[BaseModel]):
        self.calls.append((messages, response_model))
        if self.error:
            raise self.error
        if self.result is not None:
            return self.result
        document_id = next(d for d in document_ids() if turn_model(d) is response_model)
        return turn(document_id)
