from datetime import date

import pytest

from app.chat.schemas import ChatMessage, ChatTurn
from app.chat.service import merge_fields, run_chat
from tests.chat_fixtures import FakeLLM, nda_fields, party


def test_prompt_includes_today_and_current_fields():
    fake = FakeLLM()
    run_chat(
        fake,
        [ChatMessage(role="user", content="Hello")],
        nda_fields(governing_law="Delaware"),
        date(2027, 3, 1),
    )

    system = fake.calls[0][0]["content"]
    assert "Today is 2027-03-01" in system
    assert '"governingLaw": "Delaware"' in system


def test_reply_is_trimmed():
    fake = FakeLLM(ChatTurn(reply="\n Hi there \n", fields=nda_fields()))
    turn = run_chat(fake, [ChatMessage(role="user", content="Hi")], nda_fields(), date.today())
    assert turn.reply == "Hi there"


def test_null_keeps_known_values_and_values_overwrite():
    current = nda_fields(governing_law="Delaware", party1=party(name="Jane", company="Acme"))
    proposed = nda_fields(
        purpose=None,
        governing_law=None,
        jurisdiction="New Castle, DE",
        party1=party(name=None, company="Acme Inc."),
    )

    merged = merge_fields(current, proposed)

    assert merged.purpose == "Evaluating a partnership."
    assert merged.governing_law == "Delaware"
    assert merged.jurisdiction == "New Castle, DE"
    assert merged.party1.name == "Jane"
    assert merged.party1.company == "Acme Inc."


def test_empty_string_clears_a_value():
    merged = merge_fields(nda_fields(modifications="No assignment."), nda_fields(modifications=""))
    assert merged.modifications == ""


def test_open_ended_terms_drop_their_years():
    merged = merge_fields(
        nda_fields(),
        nda_fields(
            mnda_term_type="untilTerminated",
            mnda_term_years=3,
            confidentiality_term_type="perpetuity",
            confidentiality_term_years=5,
        ),
    )
    assert (merged.mnda_term_type, merged.mnda_term_years) == ("untilTerminated", None)
    assert (merged.confidentiality_term_type, merged.confidentiality_term_years) == (
        "perpetuity",
        None,
    )


@pytest.mark.parametrize(
    ("current_years", "proposed_years", "expected"),
    [(None, None, 1), (3, None, 3), (1, 0, 1), (1, 500, 99), (1, 4, 4)],
)
def test_fixed_term_years_are_kept_in_range(current_years, proposed_years, expected):
    merged = merge_fields(
        nda_fields(mnda_term_years=current_years),
        nda_fields(mnda_term_years=proposed_years),
    )
    assert merged.mnda_term_years == expected


@pytest.mark.parametrize(
    ("current", "proposed", "expected"),
    [
        ("2026-12-07", "2027-01-15", "2027-01-15"),  # a valid new date wins
        ("2026-12-07", "next Tuesday", "2026-12-07"),  # an invalid one keeps the current date
        (None, "soon", None),
    ],
)
def test_effective_date_must_be_iso(current, proposed, expected):
    merged = merge_fields(nda_fields(effective_date=current), nda_fields(effective_date=proposed))
    assert merged.effective_date == expected
