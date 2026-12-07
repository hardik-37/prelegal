from datetime import date

import pytest

from app.chat.schemas import ChatMessage
from app.chat.service import merge_fields, run_chat
from app.documents.models import fields_model
from app.documents.registry import get_document
from tests.chat_fixtures import CSA, NDA, FakeLLM, fields, party, turn, unknown_fields

NDA_DOC = get_document(NDA)
CSA_DOC = get_document(CSA)
HELLO = [ChatMessage(role="user", content="Hello")]


def merge(doc_id: str, current, **proposed):
    parties = proposed.pop("parties", None)
    llm_fields = fields_model(doc_id).model_validate(unknown_fields(doc_id, parties, **proposed))
    return merge_fields(get_document(doc_id), current, llm_fields).model_dump(by_alias=True)


def test_prompt_describes_the_document_and_current_fields():
    fake = FakeLLM()
    run_chat(fake, CSA_DOC, HELLO, fields(CSA, governingLaw="Delaware"), date(2027, 3, 1))

    system = fake.calls[0][0][0]["content"]
    assert "Today is 2027-03-01" in system
    assert "working on: Cloud Service Agreement" in system
    assert "- customer: Customer - " in system
    assert "- subscriptionPeriod: Subscription Period - " in system
    assert '"governingLaw": "Delaware"' in system
    # The catalog of every document, for routing and unsupported requests.
    assert "- pilot-agreement: Pilot Agreement - " in system


def test_reply_is_trimmed():
    fake = FakeLLM(turn(NDA, reply="\n Hi there \n"))
    assert run_chat(fake, NDA_DOC, HELLO, fields(), date.today()).reply == "Hi there"


def test_null_keeps_known_values_and_values_overwrite():
    current = fields(
        NDA, governingLaw="Delaware", parties={"party1": party(name="Jane", company="Acme")}
    )

    merged = merge(
        NDA,
        current,
        chosenCourts="New Castle, DE",
        parties={"party1": party(company="Acme Inc.")},
    )

    assert merged["values"]["purpose"].startswith("Evaluating whether")
    assert merged["values"]["governingLaw"] == "Delaware"
    assert merged["values"]["chosenCourts"] == "New Castle, DE"
    assert merged["parties"]["party1"] == party(name="Jane", company="Acme Inc.")


def test_empty_string_clears_a_value():
    merged = merge(NDA, fields(modifications="No assignment."), modifications="")
    assert merged["values"]["modifications"] == ""


def test_options_without_years_drop_their_years():
    merged = merge(
        NDA,
        fields(),
        mndaTerm="untilTerminated",
        mndaTermYears=3,
        confidentialityTerm="perpetuity",
        confidentialityTermYears=5,
    )
    assert (merged["values"]["mndaTerm"], merged["values"]["mndaTermYears"]) == (
        "untilTerminated",
        None,
    )
    assert merged["values"]["confidentialityTermYears"] is None


@pytest.mark.parametrize(
    ("current_years", "proposed_years", "expected"),
    [(None, None, 1), (3, None, 3), (1, 0, 1), (1, 500, 99), (1, 4, 4)],
)
def test_option_years_are_kept_in_range(current_years, proposed_years, expected):
    merged = merge(NDA, fields(mndaTermYears=current_years), mndaTermYears=proposed_years)
    assert merged["values"]["mndaTermYears"] == expected


@pytest.mark.parametrize(
    ("current", "proposed", "expected"),
    [
        ("2026-12-07", "2027-01-15", "2027-01-15"),  # a valid new date wins
        ("2026-12-07", "next Tuesday", "2026-12-07"),  # an invalid one keeps the current date
        (None, "soon", None),
    ],
)
def test_dates_must_be_iso(current, proposed, expected):
    merged = merge(CSA, fields(CSA, orderDate=current), orderDate=proposed)
    assert merged["values"]["orderDate"] == expected
