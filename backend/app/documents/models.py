"""Pydantic models built from the registry, one set per document.

Each document gets a fields model ({values, parties}) and a turn model (the LLM's
structured output). Both are shaped for strict JSON Schema: every key is
required, null means "not known yet", and there are no defaults.
"""

from functools import cache
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, create_model
from pydantic.alias_generators import to_camel

from app.documents.registry import FieldDef, document_ids, get_document

_STRICT = ConfigDict(extra="forbid")


class Party(BaseModel):
    """The details collected for each party, whatever its role."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")

    name: str | None = Field(description="Name of the person who signs")
    title: str | None = Field(description="Their job title")
    company: str | None = Field(description="The company name")
    notice_address: str | None = Field(description="Email or postal address for legal notices")


def _class_name(document_id: str, suffix: str) -> str:
    return "".join(part.title() for part in document_id.split("-")) + suffix


def _value_fields(field: FieldDef) -> dict[str, Any]:
    if field.kind == "choice":
        options = "; ".join(f'"{o.value}" = {o.label}' for o in field.options)
        kind: Any = Literal[tuple(o.value for o in field.options)]
        out = {field.key: (kind | None, Field(description=f"{field.description}. {options}"))}
    else:
        date_hint = " (YYYY-MM-DD)" if field.kind == "date" else ""
        out = {field.key: (str | None, Field(description=field.description + date_hint))}
    if field.takes_years:
        out[field.years_key] = (
            int | None,
            Field(description=f"Number of years for {field.label}, when the option takes years"),
        )
    return out


@cache
def fields_model(document_id: str) -> type[BaseModel]:
    doc = get_document(document_id)
    if doc is None:
        raise KeyError(document_id)
    values: dict[str, Any] = {}
    for field in doc.fields:
        values.update(_value_fields(field))
    values_model = create_model(_class_name(doc.id, "Values"), __config__=_STRICT, **values)
    parties_model = create_model(
        _class_name(doc.id, "Parties"),
        __config__=_STRICT,
        **{r.key: (Party, Field(description=f"{r.label}: {r.description}")) for r in doc.roles},
    )
    return create_model(
        _class_name(doc.id, "Fields"),
        __config__=_STRICT,
        values=(values_model, ...),
        parties=(parties_model, ...),
    )


@cache
def turn_model(document_id: str) -> type[BaseModel]:
    """The LLM's structured output for one chat turn about this document."""
    return create_model(
        _class_name(document_id, "Turn"),
        __config__=_STRICT,
        reply=(str, Field(description="Your message to the user, plain text")),
        suggestedDocument=(
            Literal[document_ids()] | None,
            Field(description="A different supported document to suggest switching to, or null"),
        ),
        fields=(fields_model(document_id), Field(description="The complete, updated fields")),
    )
