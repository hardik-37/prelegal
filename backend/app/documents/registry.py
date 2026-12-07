"""The supported legal documents, read from registry.json.

registry.json is the single source of truth for both sides: the backend builds
each document's prompt and strict LLM schema from it, and the frontend reads it
at build time to render cover pages and the document picker.
"""

import json
import re
from functools import cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

REGISTRY_PATH = Path(__file__).with_name("registry.json")

# Field keys become JSON keys in the LLM schema and the API: keep them camelCase.
_KEY = re.compile(r"^[a-z][A-Za-z0-9]*$")


class _Def(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class OptionDef(_Def):
    value: str
    label: str
    # The option needs a number of years, kept in the companion "<key>Years" value.
    takes_years: bool = Field(default=False, alias="takesYears")


class FieldDef(_Def):
    key: str = Field(pattern=_KEY.pattern)
    label: str
    kind: Literal["text", "date", "choice"]
    description: str
    options: tuple[OptionDef, ...] = ()
    default: str | None = None
    default_years: int | None = Field(default=None, alias="defaultYears")
    default_today: bool = Field(default=False, alias="defaultToday")
    # Template variables this field fills in (used to check the registry against templates).
    variables: tuple[str, ...] = ()

    @property
    def takes_years(self) -> bool:
        return any(o.takes_years for o in self.options)

    @property
    def years_key(self) -> str:
        return f"{self.key}Years"

    @model_validator(mode="after")
    def _check(self) -> "FieldDef":
        if (self.kind == "choice") != bool(self.options):
            raise ValueError(f"{self.key}: choice fields, and only they, need options")
        if self.default is not None and self.options:
            if self.default not in {o.value for o in self.options}:
                raise ValueError(f"{self.key}: default is not one of its options")
        return self


class RoleDef(_Def):
    key: str = Field(pattern=_KEY.pattern)
    label: str
    description: str


class DocumentDef(_Def):
    id: str = Field(pattern=r"^[a-z][a-z0-9-]*$")
    name: str
    short_name: str = Field(alias="shortName")
    description: str
    template: str
    # "mutual-nda" keeps the NDA's own cover page; "key-terms" is the generic one.
    layout: Literal["mutual-nda", "key-terms"]
    roles: tuple[RoleDef, ...] = Field(min_length=2)
    fields: tuple[FieldDef, ...] = Field(min_length=1)
    # Template variables covered by the parties' details rather than a field.
    party_variables: tuple[str, ...] = Field(default=(), alias="partyVariables")

    @model_validator(mode="after")
    def _unique_keys(self) -> "DocumentDef":
        keys = [f.key for f in self.fields] + [f.years_key for f in self.fields if f.takes_years]
        if len(set(keys)) != len(keys):
            raise ValueError(f"{self.id}: duplicate field keys")
        if len({r.key for r in self.roles}) != len(self.roles):
            raise ValueError(f"{self.id}: duplicate role keys")
        return self


class Registry(_Def):
    documents: tuple[DocumentDef, ...] = Field(min_length=1)

    @model_validator(mode="after")
    def _unique_ids(self) -> "Registry":
        ids = [d.id for d in self.documents]
        if len(set(ids)) != len(ids):
            raise ValueError("duplicate document ids")
        return self


@cache
def get_registry() -> Registry:
    return Registry.model_validate(json.loads(REGISTRY_PATH.read_text(encoding="utf-8")))


def document_ids() -> tuple[str, ...]:
    return tuple(d.id for d in get_registry().documents)


def get_document(document_id: str) -> DocumentDef | None:
    return next((d for d in get_registry().documents if d.id == document_id), None)
