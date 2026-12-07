import logging
from datetime import date
from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, ValidationError

from app.chat.llm import LiteLLMChat, LLMError
from app.chat.rate_limit import retry_after
from app.chat.schemas import MAX_FIELD_LENGTH, ChatRequest, ChatResponse
from app.chat.service import ChatLLM, run_chat
from app.documents.models import fields_model
from app.documents.registry import get_document

logger = logging.getLogger(__name__)

router = APIRouter()


def get_chat_llm(request: Request) -> ChatLLM:
    """The LLM used by /api/chat. Tests replace it with app.dependency_overrides."""
    settings = request.app.state.settings
    if settings.openrouter_api_key is None:
        raise HTTPException(status_code=503, detail="AI chat is not configured.")
    return LiteLLMChat(
        api_key=settings.openrouter_api_key.get_secret_value(),
        model=settings.chat_model,
        timeout=settings.chat_timeout_seconds,
    )


@router.post("/chat", response_model=ChatResponse, response_model_by_alias=True)
def chat(
    body: ChatRequest, request: Request, llm: Annotated[ChatLLM, Depends(get_chat_llm)]
) -> ChatResponse:
    """One turn of the document chat: the assistant's reply and the updated fields.

    A sync route on purpose: FastAPI runs it in a worker thread, so the blocking
    LLM call does not hold up the event loop.
    """
    doc = get_document(body.document_id)
    if doc is None:
        raise HTTPException(status_code=422, detail=f"Unknown document: {body.document_id}")
    fields = _parse_fields(body.document_id, body.fields)
    # Counted last, so only turns that reach the LLM use up the limit.
    wait = request.app.state.chat_limiter.acquire(_client_ip(request))
    if wait is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many messages. Please wait a while and try again.",
            headers={"Retry-After": retry_after(wait)},
        )
    try:
        return run_chat(llm, doc, body.messages, fields, date.today())
    except LLMError:
        logger.exception("Chat LLM call failed")
        raise HTTPException(
            status_code=502, detail="The assistant could not respond. Please try again."
        ) from None


def _parse_fields(document_id: str, raw: dict[str, Any]) -> BaseModel:
    """Validate the fields against the document's model and the size limit."""
    try:
        fields = fields_model(document_id).model_validate(raw)
    except ValidationError as exc:
        raise HTTPException(
            status_code=422, detail="The fields do not match the document."
        ) from exc
    if any(len(text) > MAX_FIELD_LENGTH for text in _strings(fields.model_dump())):
        raise HTTPException(
            status_code=422, detail=f"Each field must be at most {MAX_FIELD_LENGTH} characters."
        )
    return fields


def _strings(data: Any) -> list[str]:
    if isinstance(data, dict):
        return [s for value in data.values() for s in _strings(value)]
    return [data] if isinstance(data, str) else []


def _client_ip(request: Request) -> str:
    if request.app.state.settings.trust_forwarded_for:
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        if forwarded:
            return forwarded
    return request.client.host if request.client else "unknown"
