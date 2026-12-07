from fastapi import APIRouter

from app.api import chat, health

# Every API route lives under /api. New feature routers (auth, documents) are
# included here.
api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
api_router.include_router(chat.router)
