# prelegal

Draft legal agreements from [Common Paper](https://github.com/CommonPaper) templates (`templates/`, listed in `catalog.json`).

## Layout

| Path | What it is |
|---|---|
| `frontend/` | Next.js app, built as a static site (`npm run build` → `frontend/out/`) |
| `backend/` | FastAPI app (a uv project): serves `/api/*` and the built frontend |
| `templates/` | Markdown templates, read by the frontend at build time |
| `Dockerfile` | Builds the frontend, then runs the backend on port 8000 |
| `scripts/` | Start and stop scripts for macOS, Linux and Windows |

## Run it

You need Docker. Put secrets (such as `OPENROUTER_API_KEY`) in a `.env` file at the repo root; it is passed to the container at run time and never copied into the image.

```bash
scripts/start-mac.sh      # or scripts/start-linux.sh
scripts/stop-mac.sh       # or scripts/stop-linux.sh
```

```powershell
scripts\start-windows.ps1
scripts\stop-windows.ps1
```

Then open http://localhost:8000. Sign-in is **fake** for now: any email and password work. After signing in, an AI assistant asks about your NDA in a chat and fills in the agreement as you answer. The chat needs `OPENROUTER_API_KEY` in `.env`; without it the rest of the app works and the chat reports that it is not set up.

The SQLite database (`users` and `documents` tables) is created from scratch every time the container starts.

## Develop

```bash
# Frontend (http://localhost:3000)
cd frontend && npm ci && npm run dev
npm run typecheck && npm run lint && npm test && npm run build

# Backend (http://localhost:8000; serves frontend/out if it has been built)
cd backend && uv sync
uv run uvicorn app.main:app --reload
uv run ruff check . && uv run ruff format --check . && uv run pytest
```

Backend settings come from `PRELEGAL_*` environment variables: `PRELEGAL_DB_PATH`, `PRELEGAL_STATIC_DIR`, `PRELEGAL_CHAT_MODEL` and `PRELEGAL_CHAT_TIMEOUT_SECONDS`. The OpenRouter key is read from `OPENROUTER_API_KEY`, in the environment or in the repo-root `.env`. Tests use a fake LLM and never need the key.

## Brand colours

Defined once as Tailwind theme tokens in `frontend/src/app/globals.css` (for example `bg-brand-purple`):

| Token | Hex | Use |
|---|---|---|
| `brand-yellow` | `#ecad0a` | Accent |
| `brand-blue` | `#209dd7` | Primary, links, focus |
| `brand-purple` | `#753991` | Submit buttons |
| `brand-navy` | `#032147` | Headings |
| `brand-gray` | `#888888` | Secondary text |
