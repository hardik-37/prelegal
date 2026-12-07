from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

from app.api.router import api_router
from app.chat import llm
from app.chat.rate_limit import RateLimiter
from app.config import Settings, get_settings
from app.db import init_db


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_db(settings.db_path)
        if settings.openrouter_api_key is not None:
            llm.warm_up()
        yield

    app = FastAPI(title="Prelegal", lifespan=lifespan)
    app.state.settings = settings
    app.state.chat_limiter = RateLimiter(settings.chat_limit_per_client, settings.chat_limit_total)
    app.include_router(api_router)

    # Unknown /api paths get a JSON 404, not the static site's 404 page.
    @app.api_route(
        "/api/{path:path}",
        methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        include_in_schema=False,
    )
    def api_not_found(path: str):
        raise HTTPException(status_code=404, detail="Not Found")

    # The statically exported frontend. Mounted last so it never shadows /api.
    # html=True serves index.html for directories (/login/), redirects /login to
    # /login/, and serves 404.html for missing pages.
    if settings.static_dir.is_dir():
        app.mount("/", StaticFiles(directory=settings.static_dir, html=True), name="site")

    return app


app = create_app()
