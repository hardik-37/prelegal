# Prelegal Project

## Overview

This is a SaaS product to allow users to draft legal agreements based on templates in the templates directory.
The user can carry out AI chat in order to establish what document they want and how to fill in the fields.
The available documents are covered in the catalog.json file in the project root, included here:

@catalog.json

See **Implementation Status** below for what is actually built so far.

## Development process

When instructed to build a feature:
1. Use your Atlassian tools to read the feature instructions from Jira
2. Develop the feature - do not skip any step from the feature-dev 7 step process
3. Thoroughly test the feature with unit tests and integration tests and fix any issues
4. Submit a PR using your github tools
5. Update the Implementation Status section of this file

## AI design

When writing code to make calls to LLMs, use your Cerebras skill to use LiteLLM via OpenRouter to the `openrouter/openai/gpt-oss-120b` model with Cerebras as the inference provider. You should use Structured Outputs so that you can interpret the results and populate fields in the legal document.

There is an OPENROUTER_API_KEY in the .env file in the project root.

## Technical design

The entire project should be packaged into a Docker container.
The backend should be in backend/ and be a uv project, using FastAPI.
The frontend should be in frontend/
The database should use SQLite and be created from scratch each time the Docker container is brought up, allowing for a users table with sign up and sign in.
The frontend is statically built and served via FastAPI.
There are scripts in scripts/ for:
```bash
# Mac
scripts/start-mac.sh    # Start
scripts/stop-mac.sh     # Stop

# Linux
scripts/start-linux.sh
scripts/stop-linux.sh

# Windows
scripts/start-windows.ps1
scripts/stop-windows.ps1
```
Backend available at http://localhost:8000

## Color Scheme
Defined as Tailwind theme tokens in `frontend/src/app/globals.css` (e.g. `bg-brand-purple`):
- Accent Yellow: `#ecad0a` (`brand-yellow`)
- Blue Primary: `#209dd7` (`brand-blue`)
- Purple Secondary: `#753991` (`brand-purple`, submit buttons)
- Dark Navy: `#032147` (`brand-navy`, headings)
- Gray Text: `#888888` (`brand-gray`)

## Implementation Status

### Completed (KAN-4) — PR #3
- Common Paper legal templates in `templates/` and the document list in `catalog.json`

### Completed (KAN-5) — PR #4
- Mutual NDA creator (Next.js, `frontend/`): manual form (`NdaForm`), live preview (`NdaPreview`) and PDF download via `@react-pdf/renderer` (`NdaPdfDocument`)
- Standard terms are read from the template at build time (`src/lib/nda/`)
- Vitest component/unit tests and frontend CI (`.github/workflows/frontend-ci.yml`: typecheck, lint, test, build)

### Completed (KAN-6) — PR #5
- Next.js built as a static export (`output: "export"`, `trailingSlash: true`) into `frontend/out/`
- FastAPI backend (`backend/`, uv project) with an app factory that serves `/api/*` and the static site from one process on port 8000
- Unknown `/api/*` paths return a JSON 404; static serving is protected against path traversal
- SQLite via stdlib `sqlite3` (`backend/app/db.py`), deleted and recreated on every start, with `users` and `documents` tables (schema only — nothing reads or writes them yet)
- Settings from `PRELEGAL_*` env vars via `pydantic-settings` (`PRELEGAL_DB_PATH`, `PRELEGAL_STATIC_DIR`)
- **Fake login**: `/login` page accepts any email/password; session kept in `sessionStorage` (`frontend/src/lib/auth/session.ts`); `AuthGate` redirects signed-out visitors from `/` to `/login/`. Real auth should replace only `session.ts`.
- Multi-stage `Dockerfile` (Node build stage → `python:3.13-slim` + uv), non-root user, `HEALTHCHECK`, single worker; `.env` is passed only at run time via `--env-file`, never baked into the image
- Start/stop scripts for Mac, Linux and Windows (shared logic in `scripts/lib/`) that build, run, and wait for `/api/health`
- Backend CI (`.github/workflows/backend-ci.yml`): ruff, pytest, Docker build and smoke test using the Linux scripts

### Completed (KAN-7) — PR #6
- AI chat replaces the manual NDA form (`NdaForm` removed). The left panel is `NdaChat`; the live preview and PDF download are unchanged. Fixed greeting from the frontend, so no LLM call on page load.
- `POST /api/chat` is stateless: the frontend sends the whole conversation plus the current fields; the response is `{reply, fields}`.
- Backend package `backend/app/chat/`:
  - `schemas.py`: `NdaFields` is both the wire format (camelCase) and the LLM's structured output. Strict-schema friendly: every key required, null means "not known yet", term unions flattened to `mndaTermType`/`mndaTermYears` etc. Request limits: 100 messages, 8000 chars per message, 2000 chars per field.
  - `prompts.py`: system prompt with today's date and the current fields.
  - `llm.py`: `LiteLLMChat`, the only module that imports litellm (gpt-oss-120b via OpenRouter, Cerebras provider, `reasoning_effort="low"`). Any failure becomes `LLMError`. litellm is imported in a background thread at startup (`warm_up`) because the import takes seconds.
  - `service.py`: `run_chat` and `merge_fields` — null from the LLM never erases a known value (`""` clears one), dates must be ISO, term years 1–99 and only for fixed terms; an empty or over-long reply is an `LLMError`.
- `get_chat_llm` (in `app/api/chat.py`) is the dependency tests override with a fake LLM; no test calls the real LLM, so CI needs no key.
- `OPENROUTER_API_KEY` is read into `Settings.openrouter_api_key` (`SecretStr`), from the environment or the repo-root `.env`. Without it the app still starts and `/api/chat` returns 503. Model and timeout: `PRELEGAL_CHAT_MODEL`, `PRELEGAL_CHAT_TIMEOUT_SECONDS`.
- Frontend `src/lib/nda/chat.ts` maps `NdaFormData` to and from the API fields and calls the API; on an error the failed message is handed back to the user to retry. The NDA creator now uses the brand colour tokens.

### Completed (KAN-8) — PR #7
- All 11 documents in `catalog.json` are supported (the NDA cover page is part of the Mutual NDA). `backend/app/documents/registry.json` is the single source of truth: each document's id, names, description, template, layout, party roles and key-term fields (text, date, or choice with options that may take a number of years). `tests/test_registry.py` checks it against `catalog.json` and every template variable.
- Backend `app/documents/`: `registry.py` (validated registry models, `get_document`) and `models.py` (`fields_model(id)` = `{values, parties}` and `turn_model(id)` = the LLM's strict structured output `{reply, suggestedDocument, fields}`, built per document with `create_model`).
- `POST /api/chat` now takes `{documentId, messages, fields}` and returns `{reply, documentId, fields, suggestedDocument}`. The prompt is built from the registry (catalog of documents, roles, fields). The LLM returns only changed fields (null keeps, `""` clears); `merge_fields` applies them with the KAN-7 rules. For an unsupported document the assistant says so and suggests the closest one (or none if nothing fits); it also suggests a better-fitting document (e.g. a trial → Pilot Agreement).
- Frontend: `DocumentCreator` (document picker, per-document field state, carry-over of shared fields and same-role parties when switching, "Switch to …" button on suggestions), `DocumentChat`, `DocumentPicker`. The Mutual NDA keeps its own cover page/preview/PDF via `lib/documents/ndaAdapter.ts`; other documents use a generic Key Terms cover (`lib/documents/keyTerms.ts`, `KeyTermsPreview`, `KeyTermsPdfDocument`) followed by their Standard Terms, parsed strictly at build time by `lib/documents/parseTemplate.ts` (unrecognised lines fail the build).
- The frontend reads `backend/app/documents/registry.json` at build time; the Dockerfile copies it into the frontend build stage and frontend CI watches it.

### Deployment (Vercel + Render)
- The static frontend is deployed on Vercel (root `vercel.json`: builds `frontend/`, serves `frontend/out`, rewrites `/api/*` to the Render backend). `.vercelignore` keeps `.env` and local build output out of CLI uploads.
- The backend runs the same Docker image on Render (`render.yaml` Blueprint, free plan, `PORT=8000`, health check `/api/health`). `OPENROUTER_API_KEY` is set in the Render dashboard, never committed.
- `/api/chat` is rate limited in memory (`app/chat/rate_limit.py`): 30 turns per client IP and 300 in total per hour by default (`PRELEGAL_CHAT_LIMIT_PER_CLIENT`, `PRELEGAL_CHAT_LIMIT_TOTAL`); over the limit it answers 429 with `Retry-After`. Behind the proxies `PRELEGAL_TRUST_FORWARDED_FOR=true` makes the client IP the first `X-Forwarded-For` entry.

### Not yet implemented
- Real authentication (sign up / sign in endpoints, password hashing, sessions)
- Saving and loading documents
- Sign-out button

### Current API Endpoints
- `GET /api/health` - Health check (also verifies the database)
- `POST /api/chat` - One chat turn for any supported document: `{documentId, messages, fields}` → `{reply, documentId, fields, suggestedDocument}`; 422 invalid request or unknown document, 429 rate limited, 502 AI failure, 503 no API key
