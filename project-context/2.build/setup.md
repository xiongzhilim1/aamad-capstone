# Setup — Peers & Circles (capstone MVP)

Project skeleton produced by `@project.mgr` (`*setup-project`, `*install-dependencies`, `*configure-env`, `*document-setup`). Setup only: no business logic. Traces to `project-context/1.define/sad.md` §1–§5 and `ux.md` §4.

## 1. Repository structure

```
aamad-capstone/
├── frontend/                 Next.js 16 (App Router) + TypeScript + Tailwind v4   → @frontend.eng
│   ├── app/                  ux.md screens; lib/api typed client + mock; tests/ Playwright (mock); tests-live/ live smoke suite
│   ├── next.config.ts        /api/* → BACKEND_URL rewrite (SAD §3, §6)
│   ├── AGENTS.md             written by Next.js; points agents at the bundled docs
│   └── .env.example          BACKEND_URL, NEXT_PUBLIC_API_MODE
├── backend/                  FastAPI + CrewAI, Python 3.12, uv                    → @backend.eng
│   ├── app/main.py           app factory; routes in app/api/routes (contract in backend/openapi.json)
│   ├── app/ai/               the two crew wrappers go here (SAD §4 Runtime Integration Layer)
│   ├── app/crews/config/     agents.yaml / tasks.yaml go here (CrewAI adapter rule)
│   ├── migrations/           Alembic migrations (0001 to 0006, RLS enabled on every table)
│   ├── tests/test_healthz.py smoke test
│   ├── Dockerfile            python:3.12-slim + uv, locked install, /healthz HEALTHCHECK; non-root user `app`, `$PORT`-aware start
│   └── .env.example          backend env names (SAD §4)
├── evals/                    eval suite location for @qa.eng (*run-evals)
├── docker-compose.yml        Postgres 16 + backend (local development)
├── .github/workflows/ci.yml  lint, type-check, test, build, UI/a11y/visual/live-smoke/security jobs (no deploy); promote.yml = manual promotion to `production`
└── .env.example              AAMAD_TARGET_RUNTIME (framework setting)
```

## 2. Toolchain and pinned versions

| Tool | Version | Notes |
|------|---------|-------|
| Node.js | 24.19.0 (local, nvm) | CI uses Node 24 |
| npm | bundled with Node 24 | lockfile `frontend/package-lock.json` |
| Python | 3.12.13 | `backend/.python-version`; `requires-python >=3.12,<3.13` |
| uv | 0.13.7 | lockfile `backend/uv.lock`; same version in Dockerfile and CI |
| Docker | 29.9.3, Compose v5.7.0 | Docker Desktop, installed by the operator 2026-11-15; CLI at `~/.docker/bin` |

## 3. Dependencies

**Frontend** (`create-next-app@16.4.6`, exact versions from `package.json`): `next` 16.4.6, `react` / `react-dom` 19.3.0, `tailwindcss` 4.3.3, `@tailwindcss/turbopack` 4.3.3, `eslint-config-next` 16.4.6, TypeScript 5. `npm audit --omit=dev`: **0 vulnerabilities**; 7 moderate findings are in dev-only dependencies (recorded, not fixed with `audit fix --force`).

**Backend** (resolved in `uv.lock`):

| Package | Version | Why |
|---------|---------|-----|
| `crewai[anthropic]` | 1.15.41 | runtime for the two crews (SAD Pattern Decision) |
| `anthropic` | 0.73.0 | pulled in by the CrewAI `anthropic` extra (native provider) |
| `fastapi[standard]` | 0.163.0 | API layer; includes `uvicorn` 0.54.0 |
| `sqlmodel` | 0.0.50 | ORM over SQLAlchemy (SAD §4) |
| `alembic` | 1.20.1 | migrations |
| `psycopg[binary]` | 3.3.9 | Postgres driver (Supabase in production) |
| `pydantic-settings` | 2.16.3 | env-based config |
| `pyyaml` | (locked in `uv.lock`) | direct dependency: loads the crew YAML config |
| dev: `pytest` 9.2.0, `httpx` 0.28.1, `ruff` 0.17.5, `mypy` 2.4.1, `types-pyyaml` | | tests, lint, types |

Added by `@frontend.eng`: `lucide-react` 1.73.0 (icons), `openapi-fetch` 0.17.0, and dev `openapi-typescript` 7.13.0 (typed client from `backend/openapi.json`) and `@playwright/test` 1.65.1. No UI component library.

## 4. Environment

Names only; real values never committed (`.env` and `.env.*` are git-ignored except `.env.example`).

- `backend/.env.example`: `ANTHROPIC_API_KEY`, `DATABASE_URL`, `SESSION_SECRET`, `DEMO_ACCESS_CODE`, `JOURNAL_KEYS` (required), `ALLOWED_ORIGINS`, `AI_SPEND_CAP_USD` (20), `AI_MODEL_SUGGEST` / `AI_MODEL_ASSIST` (`claude-sonnet-5-5`), `AAMAD_TARGET_RUNTIME`, `AI_EFFORT` (`low`), `COOKIE_SECURE` (`true`), `TRACE_LOG_DIR`.
- `frontend/.env.example`: `BACKEND_URL` (server-side, used by the rewrite) and `NEXT_PUBLIC_API_MODE` (`mock` or `live`, not a secret).
- Root `.env.example`: `AAMAD_TARGET_RUNTIME=crewai`.

## 5. Local development

```bash
# one-time
cp backend/.env.example backend/.env          # copy, don't rename; then fill ANTHROPIC_API_KEY etc.
cp frontend/.env.example frontend/.env.local
cd frontend && npm install && cd ..
cd backend && uv sync && cd ..

# run (Docker Desktop required for the database)
docker compose up db                           # Postgres on :5432
cd backend && uv run alembic upgrade head && uv run python -m app.seed   # schema + synthetic seed
cd backend && uv run uvicorn app.main:app --reload --port 8000
cd frontend && npm run dev                     # http://localhost:3000, mock API unless NEXT_PUBLIC_API_MODE=live
# live mode against the local backend (BACKEND_URL is fixed at build time):
cd frontend && NEXT_PUBLIC_API_MODE=live BACKEND_URL=http://localhost:8000 npm run build && npx next start -p 3000
cd frontend && DEMO_ACCESS_CODE=... npm run test:live   # live smoke suite (tests-live/)

# checks
cd backend && uv run ruff check . && uv run mypy app && uv run pytest -q
cd frontend && npm run lint && npx next typegen && npx tsc --noEmit && npm run build
cd frontend && npx playwright install chromium && npm run test:ui && npm run test:visual
cd frontend && npm run test:a11y                 # axe accessibility scan (tests/a11y.spec.ts); fails on serious/critical
```

If the shell has a project-root virtualenv active, `unset VIRTUAL_ENV` before `uv run` in `backend/` (uv otherwise warns and uses `backend/.venv` anyway).

## 6. CI

`.github/workflows/ci.yml` runs on pull requests and pushes to `main`: backend (uv sync from lock, ruff, ruff format check, mypy, pytest against a Postgres 16 service, Docker build) and frontend (npm ci, eslint, tsc, next build). No deploy step (delivery-workflow rule). Added in Deliver (2026-11-23, `@devops.eng`): `frontend-ui` (`test:ui` + `test:a11y`), `frontend-visual` (macOS, advisory), `live-smoke` (`test:live` against a production build, no model key) and `security` (gitleaks, `npm audit`, advisory pip-audit). Promotion to the `production` branch (which Railway and Vercel deploy) is manual via `.github/workflows/promote.yml`. The manual evals workflow is added by `@qa.eng`.

## 7. Verification (2026-11-15)

| Check | Result |
|-------|--------|
| Backend `pytest` (`/healthz`) | 1 passed |
| Backend `ruff check`, `ruff format --check`, `mypy --strict app` | passed |
| Frontend `eslint`, `tsc --noEmit`, `next build` | passed |
| Backend served `GET /healthz` locally | `{"status":"ok"}` |
| Frontend proxy `GET /api/healthz` on :3000 | `{"status":"ok"}`, confirming the SAD §6 rewrite |
| `docker compose up -d db` | passed: Postgres 16.16, healthy on :5432 |
| `docker build backend` and `GET /healthz` from the container | passed: `{"status":"ok"}` |
| `docker compose up backend` (full stack) | **not tested**: needs `backend/.env` |
| CI workflow on GitHub | First run (43716537343): backend passed; frontend failed at `tsc` (`LayoutProps` not found: route types are generated into `.next/`). Fixed by adding `npx next typegen` before `tsc`. Re-run 43717428493 on `afe9a83`: **backend passed, frontend passed** |

## 8. Spec drift for `@system.arch` (reported, not patched)

1. **Model provider path**: the SAD says the crews call the model "through CrewAI's model layer (LiteLLM)". CrewAI 1.15.41 offers a native Anthropic provider via the `anthropic` extra, which was installed instead of LiteLLM (fewer layers). OQ-A03 still applies and now reads: verify that `anthropic` 0.73.0 inside CrewAI can call `claude-sonnet-5-5` without `temperature`, and whether it passes structured outputs and `effort`; if the pinned SDK is too old, decide between upgrading it or calling it outside CrewAI.
2. **Frontend env name**: SAD §4 lists `NEXT_PUBLIC_API_BASE_URL`. Because the browser calls relative `/api/*` (SAD §3/§6 rewrite), the frontend needs only a server-side `BACKEND_URL` for the backend address; its one public variable, `NEXT_PUBLIC_API_MODE`, only switches between mock and live.

## Sources

- `project-context/1.define/sad.md` (v1, §1–§5, Model and Context Strategy), `ux.md` (approved), `prd.md` (v1.2)
- `.claude/rules/adapter-crewai.md`, `.claude/rules/aamad-core.md`
- Operator decisions 2026-11-15: install Docker Desktop; Tailwind + CSS variables; scaffold and install
- Package registries (npm, PyPI via uv) at install time, 2026-11-15

## Assumptions

- `create-next-app@16.4.6` defaults (`cacheComponents`, `partialPrefetching`) are kept; `@frontend.eng` may change them.
- The scaffold's `frontend/README.md` was removed (persona rule: no README); `frontend/AGENTS.md` from Next.js was kept because it points coding agents at the version-matched docs.
- Palette C tokens are not written here; `@frontend.eng` maps them per ux.md §4.

## Open Questions

- OQ-A03 (updated above): native Anthropic SDK 0.73.0 compatibility with 5.5-generation parameters.
- Whether to fix the 7 moderate dev-dependency audit findings now or leave them to Next.js updates.

## Audit

- 2026-11-15 — persona: `project-mgr` — actions: `*setup-project`, `*install-dependencies`, `*configure-env`, `*document-setup` — runtime resolved: `crewai` (env `AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml`) — no model calls made; no secrets written.
- 2026-11-15 — persona: `project-mgr` — action: `sync-docs` — Doc sync: no descriptive updates (setup.md is the only allowlisted doc and was written in this change set; the root README describes the AAMAD framework, not the app). Spec drift is reported in §8 for `@system.arch`.
- 2026-11-15 — persona: `project-mgr` — action: `*document-setup` (update) — Docker verified: compose db healthy; backend image builds and serves /healthz.
- 2026-11-15 — persona: `project-mgr` — action: CI fix — added `next typegen` before `tsc` in CI and in the local check command.
- 2026-11-16 — persona: `backend-eng` — action: `sync-docs` — operator approved all five items: §1 tree (main.py, migrations), §3 (`pyyaml`, `types-pyyaml`), §4 (three new env names), §5 (migrate and seed step). Source: `backend/app/main.py`, `backend/migrations/`, `backend/pyproject.toml`, `backend/.env.example`, `backend/app/seed.py`.
- 2026-11-17 — persona: `frontend-eng` — action: `sync-docs` — operator approved all six items: §1 tree (app, .env.example), §3 frontend dependencies, §4 `NEXT_PUBLIC_API_MODE`, §5 Playwright check, §8 item 2 wording. Source: `frontend/package.json`, `frontend/.env.example`, `frontend/lib/api/http.ts`.
- 2026-11-21 — operator-approved `sync-docs` from `integration-eng`: §1 tree (`tests-live/`), §5 live-mode run and `test:live`. Source: `frontend/lib/api/http.ts`, `frontend/.env.example`, `frontend/package.json`, `frontend/playwright.live.config.ts`.
- 2026-11-22 — persona: `frontend-eng` — action: `sync-docs` (operator-approved 2026-11-22) — §5 checks: added `npm run test:a11y` (axe accessibility scan, `frontend/tests/a11y.spec.ts`). Source: `frontend/package.json`.
- 2026-11-28 — operator-approved `sync-docs` from `devops-eng` (Deliver): §1 tree (Dockerfile, CI and promote workflows), §6 CI jobs and manual promotion. Source: `backend/Dockerfile`, `.github/workflows/ci.yml`, `.github/workflows/promote.yml`.
- 2026-11-29 — operator-approved `sync-docs` from `frontend-eng`: Assumptions, palette name (Palette C). Source: `frontend/app/tokens.css`.
- 2026-11-29 — persona: `backend-eng` — action: `sync-docs` — operator approved all 12 descriptive updates for PRD v1.3 slice 1 (journal, `JOURNAL_KEYS`, migration `0004`).
- 2026-11-30 — persona: `frontend-eng` — action: `sync-docs` (operator-approved) — migration range. Source: migration `0005`.
- 2026-11-30 — personas: `backend-eng`, `frontend-eng` — action: `sync-docs` — operator approved all six items for slice 2 (migration `0006`, test count, `card-actions.tsx`, Discover opens on One at a time). Spec drift left for `@system.arch`: `sad.md` status line and `users.avatar`.
