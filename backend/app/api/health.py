import sqlite3
from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from app.db import get_db

router = APIRouter()


@router.get("/health")
def health(db: Annotated[sqlite3.Connection, Depends(get_db)]):
    """Report whether the app is up and its database answers queries."""
    try:
        db.execute("SELECT 1 FROM users LIMIT 1").fetchall()
    except sqlite3.Error:
        return JSONResponse({"status": "error", "db": "unavailable"}, status_code=503)
    return {"status": "ok", "db": "ok"}
