from fastapi import APIRouter

from app.api import health

# Every API route lives under /api. New feature routers (auth, chat, documents)
# are included here.
api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
