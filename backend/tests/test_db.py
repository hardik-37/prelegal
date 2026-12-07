import sqlite3
from contextlib import closing

import pytest
from fastapi.testclient import TestClient

from app.db import connect
from app.main import create_app


@pytest.fixture
def conn(client, settings):
    with closing(connect(settings.db_path)) as c:
        yield c


def columns(conn: sqlite3.Connection, table: str) -> list[str]:
    return [row["name"] for row in conn.execute(f"PRAGMA table_info({table})")]


def add_user(conn: sqlite3.Connection, email: str = "jane@example.com") -> int:
    cur = conn.execute("INSERT INTO users (email, password_hash) VALUES (?, 'x')", (email,))
    return cur.lastrowid


def test_app_start_creates_both_tables(conn):
    assert columns(conn, "users") == ["id", "email", "password_hash", "created_at"]
    assert columns(conn, "documents") == [
        "id",
        "user_id",
        "doc_type",
        "title",
        "fields",
        "created_at",
        "updated_at",
    ]


def test_user_emails_are_unique(conn):
    add_user(conn)
    with pytest.raises(sqlite3.IntegrityError):
        add_user(conn)


def test_documents_need_an_existing_user(conn):
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute("INSERT INTO documents (user_id, doc_type, title) VALUES (999, 'nda', 't')")


def test_document_fields_must_be_json(conn):
    user_id = add_user(conn)
    conn.execute(
        "INSERT INTO documents (user_id, doc_type, title, fields) VALUES (?, 'nda', 't', ?)",
        (user_id, '{"party": "Acme"}'),
    )
    with pytest.raises(sqlite3.IntegrityError):
        conn.execute(
            "INSERT INTO documents (user_id, doc_type, title, fields) VALUES (?, 'nda', 't', ?)",
            (user_id, "not json"),
        )


def test_deleting_a_user_deletes_their_documents(conn):
    user_id = add_user(conn)
    conn.execute(
        "INSERT INTO documents (user_id, doc_type, title) VALUES (?, 'nda', 't')", (user_id,)
    )
    conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
    assert conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0] == 0


def test_every_start_gets_a_fresh_database(settings):
    with TestClient(create_app(settings)):
        with closing(connect(settings.db_path)) as conn:
            add_user(conn)
            conn.commit()

    with TestClient(create_app(settings)):
        with closing(connect(settings.db_path)) as conn:
            assert conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0
