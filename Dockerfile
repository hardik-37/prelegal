# ---- Stage 1: build the static frontend ----
# The build reads ../templates/*.md and the document registry owned by the backend,
# so both sit next to frontend/ as they do in the repo.
FROM node:24-slim AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
COPY templates/ /src/templates/
COPY backend/app/documents/registry.json /src/backend/app/documents/registry.json
RUN npm run build

# ---- Stage 2: Python runtime serving the API and the static site ----
FROM python:3.13-slim AS runtime
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH"

WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev
COPY backend/app ./app
COPY --from=frontend /src/frontend/out /app/frontend/out

# The database lives in the container filesystem and is recreated at every start.
ENV PRELEGAL_STATIC_DIR=/app/frontend/out \
    PRELEGAL_DB_PATH=/app/data/prelegal.db
RUN useradd --system --create-home prelegal && mkdir -p /app/data && chown prelegal /app/data
USER prelegal

EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health')"]
# One worker on purpose: each worker would recreate the SQLite database at startup.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
