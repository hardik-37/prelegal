import logging
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request

from app.chat.llm import LiteLLMChat, LLMError
from app.chat.schemas import ChatRequest, ChatTurn
from app.chat.service import ChatLLM, run_chat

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


@router.post("/chat", response_model=ChatTurn, response_model_by_alias=True)
def chat(body: ChatRequest, llm: Annotated[ChatLLM, Depends(get_chat_llm)]) -> ChatTurn:
    """One turn of the NDA chat: the assistant's reply and the updated fields.

    A sync route on purpose: FastAPI runs it in a worker thread, so the blocking
    LLM call does not hold up the event loop.
    """
    try:
        return run_chat(llm, body.messages, body.fields, date.today())
    except LLMError:
        logger.exception("Chat LLM call failed")
        raise HTTPException(
            status_code=502, detail="The assistant could not respond. Please try again."
        ) from None
