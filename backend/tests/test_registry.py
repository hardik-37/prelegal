"""The registry must match catalog.json and the templates it points to."""

import json
import re

import pytest

from app.config import REPO_ROOT
from app.documents.registry import Registry, get_registry

DOCUMENTS = get_registry().documents
VARIABLE = re.compile(r'<span class="\w+_link"[^>]*>(.*?)</span>')


def template_variables(path: str) -> set[str]:
    text = (REPO_ROOT / path).read_text(encoding="utf-8")
    return {re.sub(r"['’]s$", "", name.strip()) for name in VARIABLE.findall(text)}


def test_registers_every_catalog_document():
    catalog = json.loads((REPO_ROOT / "catalog.json").read_text(encoding="utf-8"))
    # The NDA cover page is part of the Mutual NDA, not a document of its own.
    templates = {t["filename"] for t in catalog["templates"]} - {
        "templates/Mutual-NDA-coverpage.md"
    }
    assert {d.template for d in DOCUMENTS} == templates
    assert len(DOCUMENTS) == 11


@pytest.mark.parametrize("doc", DOCUMENTS, ids=lambda d: d.id)
def test_every_template_variable_is_filled_in(doc):
    """Each variable in the template is a party role, a party detail or a field."""
    covered = {r.label for r in doc.roles} | set(doc.party_variables)
    covered |= {v for f in doc.fields for v in f.variables}
    assert template_variables(doc.template) - covered == set()


@pytest.mark.parametrize("doc", DOCUMENTS, ids=lambda d: d.id)
def test_fields_refer_to_their_template(doc):
    found = template_variables(doc.template)
    for field in doc.fields:
        assert not field.variables or set(field.variables) & found, field.key


def test_rejects_invalid_registries():
    nda = get_registry().model_dump(by_alias=True)["documents"][0]
    with pytest.raises(ValueError, match="duplicate document ids"):
        Registry.model_validate({"documents": [nda, nda]})

    bad_choice = json.loads(json.dumps(nda))
    bad_choice["fields"][2]["default"] = "forever"
    with pytest.raises(ValueError, match="default is not one of its options"):
        Registry.model_validate({"documents": [bad_choice]})
