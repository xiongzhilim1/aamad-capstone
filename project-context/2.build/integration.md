# Integration — Peers & Circles (capstone MVP)

Integration by `@integration.eng` (`*integrate-api`, `*verify-messageflow`, `*log-integration`). The Next.js frontend now runs in live mode against the FastAPI + CrewAI backend through the `/api` rewrite, and every MVP journey was verified end to end on a local stack. Hosting is not chosen yet (`@devops.eng`); nothing was deployed.

## 1. How the pieces connect

| Layer | Setting | Where |
|-------|---------|-------|
| Browser | Calls relative `/api/*` on the frontend origin, `credentials: "same-origin"`, no token | `frontend/lib/api/http.ts` |
| Mode switch | `NEXT_PUBLIC_API_MODE=live` sends requests to the network; unset or `mock` keeps the in-browser mock. Inlined at build time | `frontend/lib/api/http.ts`, `frontend/.env.example` |
| Proxy | Next.js rewrite `/api/:path*` → `${BACKEND_URL}/:path*` (strips `/api`) | `frontend/next.config.ts` |
| Session | Backend sets `pc_session` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, no `Domain`), so the browser stores it for the frontend origin: a first-party cookie | `backend/app/security.py` |
| CORS | `ALLOWED_ORIGINS` (local: `http://localhost:3000`). Not used by the browser path, which is same-origin; second layer only (SAD §8) | `backend/app/main.py`, `backend/.env.example` |
| Contract | `backend/openapi.json` → `frontend/lib/api/schema.d.ts` (`npm run gen:api`); one typed client function per operation | `frontend/lib/api/client.ts` |

No integration code had to change: the client, rewrite and cookie design in the SAD worked as built. The work was verification, one mock-fidelity fix and a repeatable live smoke suite.

### Running the stack locally (live mode)

```bash
docker compose up -d db
cd backend && uv run python -m app.seed --reset && uv run uvicorn app.main:app --port 8000
cd frontend && NEXT_PUBLIC_API_MODE=live BACKEND_URL=http://localhost:8000 npm run build \
  && NEXT_PUBLIC_API_MODE=live BACKEND_URL=http://localhost:8000 npx next start -p 3000
cd frontend && DEMO_ACCESS_CODE=<value in backend/.env> npm run test:live
```

Live mode was not written into `frontend/.env.local`, because the mock Playwright suite starts `next dev` from the same folder and would then run against the backend. To run `next dev` live, pass the two variables on the command line instead.

## 2. Runtime-specific behaviour (crewai)

Resolved runtime: `crewai` (`AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml`). The adapter shapes the integration in these ways:

- **Request/response, no streaming.** `POST /suggestions` and `POST /me/profile/draft` return one JSON body after a single crew kickoff (`Process.sequential`). The UI shows a running state, not progressive output.
- **AI endpoints never fail with an HTTP error for model problems.** They return 200 with `status: "ok" | "draft" | "fallback"`; the fallback codes and messages in `backend/app/ai/controls.py` match the mock's (`frontend/lib/api/mock/handlers.ts`) word for word.
- **Time budget.** Backend wall clock around a kickoff is 20 s; the Next.js rewrite proxy's default timeout is 30 s, so the proxy never cuts a slow AI call short. Observed live latency was 4.1 to 4.5 s.
- **Cancel is client-only.** Aborting the fetch stops the UI waiting; the crew run still finishes, writes its trace and counts against the hourly limit (backend.md §9).
- **Drafts and the circuit breaker are in process memory**, keyed by session. A backend restart drops an unsaved draft (`GET /me/profile/draft` then returns 404 and the UI shows no draft) and resets the breaker.

## 3. Verification

### 3.1 Live smoke suite (`frontend/tests-live/live.spec.ts`)

New, run with `npm run test:live` (`frontend/playwright.live.config.ts`). Real browser, real backend, real Postgres, nothing mocked; 1280 px; one worker on a freshly reseeded database. Suggest and Summarise accept either a model answer or a fallback, so the suite costs nothing when the backend has no `ANTHROPIC_API_KEY`. It is not part of `test:ui` and needs no change to CI.

| # | Journey | Result |
|---|---------|--------|
| 1 | Sign-in: wrong code refused with the server's message; right code → persona picker → Discover; `pc_session` is HttpOnly, SameSite=Lax, on `localhost` | Pass |
| 2 | Sign out from Profile; a gated page then redirects to `/login` | Pass |
| 3 | Onboarding 1 → 4 (Continue, Skip, Continue without saving tags, Finish on *Not listed*) saves through `PUT /me/profile` and lands on Discover | Pass |
| 4 | Profile: save the one-line summary, reload, value persisted; `GET /me/profile/draft` is 404 with no error shown | Pass |
| 5 | Profile assistant: Summarise → draft (live) or manual pickers (fallback); text kept; draft survives reload; *Save these* saves | Pass, both branches |
| 6 | Discover: a filter chip narrows the list and clearing it restores it; Suggest → AI cards (live) or fallback banner; `POST /suggestions` is 200 | Pass, both branches |
| 7 | Connections: Mei accepts Ravi's request; connection page; *Share my contact details* → "You: sharing · Ravi: not yet" | Pass |
| 8 | Ask to connect from Discover → toast → listed under *Waiting on them* | Pass |
| 9 | Circles: Ken asks to join Founders' Table; Felix (second browser context) sees Ken and Ravi under *Applicants*, approves Ken; Ken is then a member | Pass |
| 10 | Events: submitted event not listed (AC-006); register for the Open Evening from *Going* | Pass |
| 11 | Events: Grace (never registered) → *I was there* → wrong code refused ("That code didn't work…") → seed code confirms → reconnect opt-in → *People from this event* lists people | Pass |
| 12 | Admin: Ada approves the Pricing Workshop from the queue; it then appears under Events | Pass |
| 13 | A member opening `/admin` sees "Only the admin can open this area." | Pass |

Final runs (2026-11-21): 13 passed with AI in fallback (no key, US$0); tests 5 and 6 also passed once with the real model.

### 3.2 Contract checks through the proxy (curl on `:3000/api`)

| Check | Result |
|-------|--------|
| `GET /healthz` through the rewrite | 200 `{"status":"ok"}` |
| 401 without a session | `{"error":{"code":"not_signed_in",…,"trace_id","fallback":null}}` |
| 422 with an `actor_id` in the body | `validation_error` with `fields[]` naming `actor_id` (MN-011) |
| `GET /me/profile/draft` with no draft | **404** `not_found` "There is no draft to show." (frontend.md open item: confirmed) |
| Unpublished event by id | 404 `not_found` |
| Unhandled error (database stopped mid-session) | **500** `{"error":{"code":"internal_error","message":"Something went wrong on our side. Nothing was lost; please try again.","trace_id":…,"fallback":null}}`; 200 again once the database was back (frontend.md open item: confirmed, see D-3) |
| CORS from `https://evil.example` | no `Access-Control-Allow-Origin` |
| CORS from `http://localhost:3000` | `Access-Control-Allow-Origin: http://localhost:3000`, credentials allowed |
| Headers the rewrite forwards | `cookie`, `x-forwarded-for` (the client's value, passed through unchanged), `x-forwarded-host`; the backend's peer address is the Next.js server |

### 3.3 Regression

| Check | Result |
|-------|--------|
| Backend `uv run pytest -q` | 80 passed |
| Frontend `npm run lint`, `tsc --noEmit` (includes the new files) | passed |
| Frontend `npm run build` with `NEXT_PUBLIC_API_MODE=live` | passed, 18 routes |
| Frontend `npm run test:ui` (mock mode) | 61 passed, 2 skipped |
| Frontend `npm run test:visual` (mock mode) | 27 passed |

### 3.4 Live model calls

| Call | Outcome | Latency | Cost |
|------|---------|---------|------|
| `draft_profile_v1`, Sonnet 5.5, effort low | `ok`, nothing dropped, `end_turn` | 4.5 s | US$0.0113 |
| `suggest_v1`, Sonnet 5.5, effort low | `ok`, nothing dropped, `end_turn` | 4.1 s | US$0.0103 |

Two calls, about US$0.022 (from `project-context/2.build/logs/model-traces.jsonl`). All other runs used the no-key fallback.

### 3.5 PRD v1.3 slice 1 (2026-11-30, branch `slice-1-journal`)

Three journeys were added to the live suite, which then had 19 tests (31 since slice 2, the QA-007 and QA-011 fixes and the landing page, one of them opt-in). Run on a scratch database (migrated to `0005`, seeded, dropped afterwards), production `next build` in live mode.

| # | Journey | Result |
|---|---------|--------|
| 17 | Journal: write, edit, add and tick an item, prep card, reload, export in both formats; the pair-mate sees none of it and gets the same 404 for a real and an unknown note id; every journal response is `no-store`; no note text in any URL | Pass |
| 18 | Catch-ups: log two, same date refused with the server's message, delete; the pair-mate sees an empty log | Pass |
| 19 | End a connection while the other person is writing: the real 404 keeps their text, focus lands on the list heading, Past connections is read-only and can be deleted | Pass |

Runs: 19 passed, reseeded, 19 passed again. Read-only mode on a fresh seed: 5 passed, 14 skipped. Read-only mode *after* a writing run fails one test (the admin has approved the event by then); that is the test data, not a defect. The suite must run on a fresh seed, as its header says.

## 4. Defects

| ID | Severity | Finding | Status |
|----|----------|---------|--------|
| D-1 | Medium (demo-day risk) | **Wrong-code lockout is shared by everyone behind the proxy.** `POST /session/demo-access` counts wrong codes per `request.client.host` (10 per hour, then 429 even for the right code). Behind the rewrite that address is the Next.js server, so ten wrong tries by any visitors lock **all** visitors out for an hour. The proxy does pass `x-forwarded-for`, but it passes a client-supplied value through unchanged, so trusting it blindly lets one person dodge the limit. `backend/app/api/routes/session.py` | **Fixed 2026-11-21 (operator chose (a)).** The limit now counts by the leftmost `X-Forwarded-For` entry, falling back to the socket address (`_visitor` in `session.py`); test `test_wrong_code_lockout_is_per_visitor_behind_the_proxy`. Locally, `next start` passes no forwarded header unless the client sends one, so the count stays shared in local runs; `@devops.eng` should confirm the frontend host sets `X-Forwarded-For` to the visitor address on the rewrite |
| D-2 | Low to medium (spend control) | **Reseeding resets the spend breaker and the AI rate limit.** `python -m app.seed --reset` truncates every table, including `model_traces`, which is what `AI_SPEND_CAP_USD` and the 10-per-hour limit count. After a reseed the in-app cap no longer reflects real cumulative spend. `backend/app/seed.py` `wipe()`, `backend/app/ai/controls.py` | **Fixed 2026-11-21 (operator decision).** `seed --reset` now keeps `model_traces`; `--wipe-traces` clears them; test `tests/test_seed.py`. The operator will also set a spend limit on the Anthropic workspace as a hard backstop |
| D-3 | Low | The mock's 500 message ("…Nothing was lost.") differed from the backend's ("…Nothing was lost; please try again."). Code and shape already matched | **Fixed** in `frontend/lib/api/mock/fetch.ts`; the matching assertion in `frontend/tests/states.spec.ts` updated |

Observations, not defects:

- **`BACKEND_URL` is baked in at build time.** Next.js writes the rewrite destination into `.next/routes-manifest.json` during `next build`, so it must be set in the build environment of the frontend host, and a new backend URL needs a rebuild.
- **An expired session mid-use** (12 h TTL) shows an error banner ("Choose a persona to continue.") on the next request instead of redirecting; a reload goes to `/login`. Acceptable for the demo.
- **`COOKIE_SECURE=true` works on `http://localhost`** in Chromium-based browsers (localhost is a secure context). Safari needs `false` locally, as `backend/.env.example` already says. In production the cookie stays Secure over HTTPS.
- **Next.js 16 keeps the previous route mounted but hidden** (`cacheComponents`). Not a user-facing problem, but test selectors must match visible elements only; the live suite does.

## 5. Files changed

- `frontend/tests-live/live.spec.ts` (new): the live smoke suite.
- `frontend/playwright.live.config.ts` (new): its config; no web server, one worker, 1280 px.
- `frontend/package.json`: `test:live` script.
- `frontend/lib/api/mock/fetch.ts`: 500 message aligned with the backend (D-3).
- `frontend/tests/states.spec.ts`: assertion updated for D-3.

No backend file changed. No `.env` or `.env.local` was written.

## Sources

- `project-context/1.define/sad.md` §3 (API client boundary), §4 (API, env), §6, §8 (cookie, CORS)
- `project-context/1.define/prd.md` (v1.2), `user-stories/` (journeys exercised above)
- `project-context/2.build/frontend.md` (§2, Open Questions for `@integration.eng`), `backend.md` (§2, §6, §9), `setup.md` (§4, §5)
- `frontend/lib/api/http.ts`, `frontend/next.config.ts`, `frontend/lib/api/mock/`, `backend/app/main.py`, `backend/app/api/errors.py`, `backend/app/api/routes/session.py`, `backend/app/security.py`, `backend/app/ai/controls.py`, `backend/app/ai/profile_assistant.py`, `backend/app/seed.py`
- `.claude/rules/adapter-crewai.md`, `aamad-core.md`, `aamad.config.yml`
- Operator decisions 2026-11-21 (OQ-B01, OQ-B02, deadline 28–29 Nov 2026, demo access code only)

## Assumptions

- The production topology is the SAD's: browser → frontend host `/api` rewrite → backend container. If `@devops.eng` puts both behind one reverse proxy instead, the cookie and CORS findings still hold, D-1 changes shape.
- The seed persona and data (`backend/app/seed.py`) are what the demo will use; the live suite names seed personas and the seed event code `CAFE42` (override with `SEED_EVENT_CODE`).
- Local verification used Chromium (Playwright) only. Safari and Firefox were not run.
- Phone and tablet layouts were not re-run live; they are covered by the mock suite and do not depend on the transport.
- No diagram was drawn: the request path is a single proxy hop already shown in the SAD, and the deadline favours fewer artifacts.

## Open Questions

- ~~**D-1**~~ Resolved 2026-11-21: option (a). The options were: (a) Count wrong codes by the first `x-forwarded-for` address when the request came through the proxy (spoofable, but it only affects a 10-per-hour limit on a code that guards synthetic data); (b) keep the per-address count but raise the limit for the demo window; (c) count globally with a higher limit and accept a shared lockout. Default if unanswered: nothing changes, and the risk is that a run of wrong codes on demo day blocks everyone for an hour (restarting the backend clears it, since the counter is in memory).
- ~~**D-2**~~ Resolved 2026-11-21: reseed keeps the log; operator to set a spend limit on the Anthropic workspace that owns `ANTHROPIC_API_KEY` as the hard backstop for the US$20 cap, and either keep `model_traces` out of `seed --reset` or avoid reseeding the deployed database after AI use. Recorded spend so far across all epics in the local log: about US$0.05.
- **For `@devops.eng`:** set `BACKEND_URL` and `NEXT_PUBLIC_API_MODE=live` at **build** time on the frontend host; set `ALLOWED_ORIGINS` to the frontend's production origin; keep `COOKIE_SECURE=true`. Consider adding `npm run test:live` against a preview deployment as a manual pre-demo check.
- **Spec drift:** none found. The SAD does not specify how wrong demo codes are limited; the per-address limit is a backend choice. Because the demo access code is the only gate (OQ-A09), D-1 matters more than it would behind deployment protection.

## Audit

- 2026-11-21T07:10Z–08:05Z — persona: `integration-eng` — actions: `*integrate-api`, `*verify-messageflow`, `*log-integration` — runtime resolved: `crewai` (env `AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml` `runtime.target`) — `project.mode`: greenfield.
- Local stack: Postgres 16 via `docker compose` (already running); backend `uvicorn` on :8000 (reseeded with `app.seed --reset` before each full run; started with `ANTHROPIC_API_KEY` empty for fallback runs); frontend `next build` + `next start` on :3000 in live mode. The database was stopped and restarted once to produce a real 500. Nothing deployed, nothing committed.
- Model calls: **2** (one `draft_profile_v1`, one `suggest_v1`; `claude-sonnet-5-5`, `effort: low`, no temperature, `max_tokens` 1,500 / 3,000 per backend.md §6). Estimated spend **US$0.022**, counted against the US$20 cap. All other AI requests in this epic were fallbacks with no model call.
- Checks: backend pytest 80 passed; frontend lint and tsc passed; live build passed; `test:ui` 61 passed / 2 skipped; `test:visual` 27 passed; `test:live` 13 passed.
- Prompt Trace: not applicable; no prompt was authored or changed. The two live calls used the backend's `suggest_v1` and `draft_profile_v1`; their traces are ids, counts and a prompt hash only (CR-013).
- 2026-11-21 — persona: `integration-eng` — action: `sync-docs` — proposal prepared for the operator (stale lines in `frontend.md` and `setup.md`); not applied, awaiting approval.
- 2026-11-21 — operator decisions on D-1 (option a) and D-2 (keep traces on reseed) applied in the main session: `backend/app/api/routes/session.py`, `backend/app/seed.py`, two new backend tests; `openapi.json` and `schema.d.ts` regenerated (description text only). Backend pytest 82 passed; frontend tsc and lint passed. No model call.
- 2026-11-30 — persona: `integration-eng` — actions: `*verify-messageflow`, `*log-integration` (PRD v1.3 slice 1) — output: `frontend/tests-live/live.spec.ts` (3 tests), this file. `sync-docs`: no updates (no descriptive document counts the live tests). Run in the main session as the persona, right after building the change, so it is not an independent check; model: claude-opus-5-5; runtime resolved: `crewai`. No model calls.
- 2026-12-01 — persona: `frontend-eng` — action: `sync-docs` (operator-approved, QA-007) — `integration.md` §3.5 live test count. Spec drift: none.
- 2026-12-01 — persona: `frontend-eng` — action: `sync-docs` (operator-approved, QA-011) — `integration.md` §3.5 live test count. Spec drift: none.
- 2026-12-07 — persona: `frontend-eng` — action: `sync-docs` (operator-approved, landing page) — `integration.md` §3.5 live test count. Spec drift: OQ-UX14, reported in ux.md.
