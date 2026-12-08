# Deploy Runbook — Peers & Circles (capstone MVP)

## Context & Instructions
Phase 3 Deliver by `@devops.eng` (`*prepare-release`, `*define-deploy`, `*configure-cicd`, `*document-deploy`). It covers hosting, the CI pipeline, the env-var matrix, access, the Live Control Register, spend and rate posture, observability, the Outcome Document, rollback, and a step-by-step live-deploy runbook. **Scope of this run: config and runbook only.** Nothing was deployed, no account was created, nothing was pushed or committed, and no external API was called. The live deploy waits for the operator's authorisation (Open Questions). Secrets appear as names only.

## Input Requirements

**QA / evals / security**: `project-context/2.build/qa.md` (verdict 2026-11-22), `evals.md` (§6.8 targeted re-run, §7 monitoring), `security.md` (re-verification 2026-11-22, §3 pre-demo checklist), `ux-review.md`
**SAD**: `project-context/1.define/sad.md` (Work Ownership, Pattern Decision, Reference Architecture, Model and Context Strategy, Control Register CR-001 to CR-017, Production Shape, §4, §5, §8, §9, §10, OQ-A05, OQ-A06, OQ-A09)
**Selected Runtime**: crewai

## Runbook — Generate All Sections Below

### 1. Release scope

**Version and summary.** Release `capstone-demo-1`: backend API `0.2.0` (`backend/app/main.py`), frontend `0.1.0` (`frontend/package.json`). It is the full MVP (Must US-001 to US-015, US-023 to US-025; Should US-016 to US-022) on synthetic data, behind a demo access code, for a live demo on 28–29 Nov 2026. Two AI touchpoints: Suggest (`suggestion_crew`, `suggest_v1`) and Summarise (`profile_assistant_crew`, `draft_profile_v1`), both Claude Sonnet 5.5 at `effort: low`.

**Minimum deploy commit: `14f39a8`** (SEC-015 fix: inflected sensitive terms, punctuation folded in leak checks; 190 backend tests pass per the main session). It contains `69f97dd` (SEC-001 to SEC-003, SEC-005, EV-001 to EV-003). The deploy commit must also contain this Deliver change set (Dockerfile, `railway.json`, `vercel.json`, CI). `promote.yml` refuses any commit that does not contain `14f39a8`.

**Gate check (`*prepare-release`, 2026-11-23):**

| Gate | Artifact | Verdict found | Result |
|------|----------|---------------|--------|
| QA | `qa.md` §1 | "Ready for Deliver from the QA gate, with the scoped known gaps in §8. No defect is open." QA-001 to QA-004 resolved or closed. Known gaps G-02, G-03, G-04, G-08 are open and scoped | **pass** |
| Evals (`quality.require_evals`, 1.0 default) | `evals.md` | Sonnet 5.5 passes every gated criterion EC-001 to EC-016. The targeted re-run after `69f97dd` (§6.8) passes, and no rollback criterion fired. Haiku 5.5 failed the challenger and must not be swapped in | **pass** |
| Security (`security.require_security_assessment`, 1.0 default) | `security.md` | "Verdict for Deliver: go." No Critical or High open. Live deploy is a go once the §3 pre-demo checklist is met | **pass, with conditions** (all §3 items carried into §8 below) |
| UX review (optional) | `ux-review.md` | No open high-severity finding. Baselines accepted by the operator (2026-11-17, 2026-11-21) | **present** |
| SEC-015 (recommended before demo) | commit `14f39a8` | Fixed by `@backend.eng` after `security.md` was written | **fixed, not yet re-verified** by `@security.eng` or covered by an EC-006 re-run (Open Questions) |

Deliver is not blocked. `aamad.config.yml` sets no `quality`, `security`, `spend` or `model` keys, so the 1.0 defaults apply and the SAD values are used for spend and model.

### 2. Hosting and CI

![Deployment: Vercel frontend, container backend, Supabase, Anthropic](../diagrams/system-arch/deployment.svg)

The topology is the SAD §5 diagram above. No new diagram was drawn: the only Deliver decision is which host runs the container.

| Component | Host | Region | Config as code | Health check |
|-----------|------|--------|----------------|--------------|
| Frontend (Next.js 16, root `frontend/`) | Vercel, Hobby | Functions `sin1` (Singapore); static and edge global | `frontend/vercel.json` | Vercel's own; `GET /login` 200 |
| Backend (FastAPI + CrewAI, one container) | **Railway**, Hobby (OQ-A05, decided here) | `asia-southeast1-eqsg3a` (Singapore) | `backend/railway.json`, `backend/Dockerfile` | `GET /healthz` → `{"status":"ok"}` |
| Database | Supabase Postgres | `ap-southeast-1` (Singapore, OQ-A06) | Alembic migrations (`backend/migrations/`) | `alembic upgrade head` in the pre-deploy step |
| Model | Anthropic API (via CrewAI native provider) | n/a | env only | traces in `model_traces` |

**Backend host decision (OQ-A05): Railway.** Requirements were Singapore, always-on, ≥ 1 GB RAM (SEC-007), GitHub deploy from a Dockerfile, and a release or pre-deploy command for `alembic upgrade head`.

| Requirement | Railway | Render | Fly.io |
|-------------|---------|--------|--------|
| Singapore | yes (`asia-southeast1-eqsg3a`) | yes | yes (`sin`) |
| Always on | yes; app sleeping is opt-in (`sleepApplication: false`) | Free tier sleeps; paid always on | yes with `auto_stop_machines = "off"` |
| ≥ 1 GB RAM | yes; Hobby allows several GB per service, billed by use | Starter is 512 MB, so Standard (2 GB) at a higher fixed price | yes; pick a 1 GB machine |
| GitHub deploy from Dockerfile | native GitHub app; branch per service | native | needs a GitHub Action with a deploy token, or the launch UI |
| Pre-deploy command | `deploy.preDeployCommand` | `preDeployCommand` (paid) | `release_command` |
| Cost for this demo | Hobby subscription plus usage (≈ 0.5 GB idle for a week is a few US$) | about US$25 a month for 2 GB | usage, about US$6 a month for 1 GB |

Railway meets every requirement with the least operator work (native GitHub deploy, config in one JSON file, no CI deploy token) and was the operator's earlier lean. Render would cost more for ≥ 1 GB; Fly.io would need a deploy token in GitHub Actions, which adds a credential and a deploy step in CI. **All plan, price, region-id and limit facts above are from memory and are marked to-confirm**: no official docs were fetched in this run (no external calls). Agent action A-1 confirms them before the operator signs up. **A-1 done 2026-11-28 (main session, official docs):** `railway.json` keys `preDeployCommand` (array), `healthcheckPath`, `healthcheckTimeout` and `multiRegionConfig` with region key `asia-southeast1-eqsg3a` confirmed ([Railway config as code](https://docs.railway.com/config-as-code/reference), [multi-region guide](https://railway.com/guides/multi-region-api-failover)); `sleepApplication` not confirmed from docs (check the service's Serverless toggle is off in the dashboard). Railway marks Config as Code as deprecated in favour of Infrastructure as Code, with a legacy cutoff of 2026-12-01 or 2027-01-01 (sources differ), after the demo; migrate post-demo. Vercel `regions: ["sin1"]`, `ignoreCommand` exit semantics and `headers` confirmed ([vercel.json](https://vercel.com/docs/project-configuration/vercel-json)). Supabase: Data API off via Integrations → Data API → *Enable Data API*; free projects pause after about a week of low activity, so keep the project active or use Pro ([securing your API](https://supabase.com/docs/guides/api/securing-your-api), [free project pausing](https://supabase.com/kb/faqs/platform/free-project-pausing)). Hobby RAM limit and price not re-checked; confirm in the Railway dashboard when setting memory.

**Start command (crewai runtime, Python).** `backend/Dockerfile`: `python:3.12-slim`, `uv sync --frozen --no-dev`, runs as non-root user `app` (uid 10001, SEC-009), venv on `PATH`, `TRACE_LOG_DIR=/srv/logs` (owned by `app`), `CMD sh -c "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"`. One process, one replica: drafts, the circuit breaker and the per-process slot cap are in memory (`integration.md` §2, `backend.md` §9). Pre-deploy: `alembic upgrade head` (same image, same env). The crews boot-check (CR-008) runs at start, so a misconfigured crew fails the health check and Railway keeps the previous deployment.

**Ports.** Container listens on `$PORT` (Railway injects it; 8000 locally). Public HTTPS on `*.up.railway.app` (Railway edge). Vercel serves HTTPS on `*.vercel.app`.

**Branching and promotion.** Railway and Vercel deploy only from the `production` branch. `main` runs CI and never deploys. `.github/workflows/promote.yml` (manual `workflow_dispatch`) fast-forwards `production` to a `main` commit that contains `14f39a8` and has a green `ci` run. `frontend/vercel.json` `ignoreCommand` skips Vercel builds for every other branch, so no mock-mode preview URLs are published. Railway's service branch is set to `production` in its UI (operator step O-6).

**CI stages** (`.github/workflows/ci.yml`; config only, never run in this session):

| Job | Runner | What it runs | Gate |
|-----|--------|--------------|------|
| `backend` | ubuntu | uv sync (locked), ruff, ruff format check, mypy strict, pytest against Postgres 16 service, `docker build` | blocking |
| `frontend` | ubuntu | npm ci, eslint, `next typegen`, tsc, `next build` | blocking |
| `frontend-ui` | ubuntu | `playwright install --with-deps chromium`, `npm run test:ui` (functional + security headers), `npm run test:a11y` (axe, fails on serious/critical) | blocking |
| `frontend-visual` | macOS | `playwright install chromium`, `npm run test:visual` | **advisory** (`continue-on-error`): baselines were captured on macOS with system fonts; promote to blocking once green on the runner. A mismatch means `*update-visual-baselines` with operator approval, never an automatic update |
| `live-smoke` | ubuntu | Postgres service, migrate, seed, uvicorn, **production** `next build` in live mode, `next start`, `npm run test:live` with per-run throwaway `DEMO_ACCESS_CODE`, `SESSION_SECRET` and `JOURNAL_KEYS`, no model key | blocking; proves the production CSP (no `'unsafe-eval'`) blocks nothing (SEC-005 residual b) |
| `security` | ubuntu | gitleaks secret scan; `npm audit --omit=dev --audit-level=high`; `pip-audit` (advisory, SEC-012 chromadb) | blocking except pip-audit |

Evals stay a separate, manual job (they spend budget; `evals.md` §8). No job deploys.

### 3. Environment and access

**Env-var matrix (names only; values live in each host's secret store).**

| Name | Where | Production value or rule | Secret | Source |
|------|-------|--------------------------|--------|--------|
| `ANTHROPIC_API_KEY` | Railway | demo-only key in a workspace with a spend limit ≤ US$20 (O-4) | yes | `backend/.env.example` |
| `DATABASE_URL` | Railway | Supabase **session pooler** URI (port 5432, IPv4), driver prefix `postgresql+psycopg://`, `sslmode=require` | yes | same |
| `SESSION_SECRET` | Railway | ≥ 32 random bytes (`openssl rand -hex 32`), set once for the demo window | yes | same |
| `DEMO_ACCESS_CODE` | Railway | ≥ 20 random characters, not the local value, not `demo` (AR-1, AR-3) | yes | same |
| `JOURNAL_KEYS` | Railway | `1:` plus base64 of 32 random bytes, production only, set before promoting, one copy kept outside Railway | yes | same |
| `ALLOWED_ORIGINS` | Railway | exactly `https://<project>.vercel.app` (no `*`, no trailing slash) | no | same |
| `AI_SPEND_CAP_USD` | Railway | `17` (OQ-E07) | no | same |
| `AI_MODEL_SUGGEST`, `AI_MODEL_ASSIST` | Railway | `claude-sonnet-5-5` (OQ-A02; Haiku failed the challenger) | no | same |
| `AI_EFFORT` | Railway | `low` | no | same |
| `AAMAD_TARGET_RUNTIME` | Railway | `crewai` | no | same |
| `COOKIE_SECURE` | Railway | `true` | no | same |
| `TRACE_LOG_DIR` | image default | `/srv/logs` (set in the Dockerfile; leave unset on Railway) | no | same |
| `FORWARDED_ALLOW_IPS` | Railway | `*` (uvicorn trusts the edge's `X-Forwarded-For`, so the access log shows the visitor; D-1 check) | no | same (commented) |
| `PORT` | Railway (injected) | do not set by hand | no | Dockerfile |
| `BACKEND_URL` | Vercel, **Production, available at build** | `https://<service>.up.railway.app` (no trailing slash). Baked into the rewrite at build time, so a change needs a redeploy | no (server-side only) | `frontend/.env.example` |
| `NEXT_PUBLIC_API_MODE` | Vercel, **Production, available at build** | `live` (inlined at build time) | no | same |

Vercel env vars are scoped to Production only; Preview builds are skipped by `ignoreCommand`. No secret is ever prefixed `NEXT_PUBLIC_`.

**Least-privilege access (policy level).**
- Anthropic: a demo-only API key in a workspace with a spend limit ≤ US$20; revoke it after the demo. The key exists only in Railway variables.
- Supabase: the backend uses the database connection string only. The Data API is turned off (SEC-004), so the anon and service-role keys reach nothing; they are not stored anywhere in the app. Dashboard access is the operator's account only, with MFA.
- Railway and Vercel: operator accounts with MFA; the GitHub apps get access to this one repository only. No deploy token is stored in GitHub (Railway and Vercel pull from the branch).
- GitHub: `promote.yml` needs `contents: write` on `GITHUB_TOKEN` and runs only by hand. Protect `production` from direct pushes by anyone other than the workflow if the plan allows (to-confirm).
- Demo users: one shared demo access code (AR-1). Anyone with the code can choose any persona, including the admin. Share the code only with demo viewers. To revoke every session, rotate `SESSION_SECRET` (SEC-006); to lock out code holders, rotate `DEMO_ACCESS_CODE`. Both changes restart the container.
- Enterprise IAM, SSO and network segmentation: Future Work.

### 4. Live Control Register

Carried forward from the SAD Control Register and `security.md` §1. "Live evidence" is what the operator or agent checks on the deployed stack; the code evidence stays in `security.md`.

| ID | Control | Owner | Fail direction | Live evidence | Escalation path |
|----|---------|-------|----------------|---------------|-----------------|
| CR-001 | Candidate eligibility filter, live at request time | backend.eng | fail closed | Smoke S-6: Suggest shows no self, unlisted or blocked person; `model_traces.input_ids` counts ≤ 50 / 20 | Disable AI (unset `ANTHROPIC_API_KEY`) → `@backend.eng` |
| CR-002 | Field allowlist serializer | backend.eng | fail closed | Trace rows hold ids and counts only (`deploy/sql/ai-health.sql`); SEC-015 fix in `14f39a8` | Same |
| CR-003 | User text as delimited data; length caps | backend.eng | fail closed | 422 on over-length input (CI pytest on the deploy commit) | `@backend.eng` |
| CR-004 | Output ids limited to the input set; ranking skew accepted | qa.eng | fail open (AR-5) | `dropped` contains `id_not_in_input_set` only rarely (query 4) | `@qa.eng` review of flagged traces |
| CR-005 | Schema validation, refusal handling, ≤ 2 calls | backend.eng | fail closed | Query 2 `over_two_calls` = 0; `with_schema_failure` low | Alert → `@backend.eng` |
| CR-006 | Grounding and eligibility guardrail (W08) + display re-check | backend.eng | fail closed per item | Query 4 drop reasons; fallback when all dropped | `@backend.eng` |
| CR-007 | Faith and sensitive-term checks | backend.eng | fail closed per item | `faith_without_opt_in`, `manual_only_tag` in query 4; SEC-015 fix in deploy commit | `@backend.eng`, `@qa.eng` (EC-006) |
| CR-008 | Zero tools; refuse to boot | backend.eng | fail closed | Railway health check passes only if `validate_config()` succeeds at start | Deploy fails, previous deployment stays live |
| CR-009 | Model output never written to domain tables | backend.eng | fail closed | Smoke S-5: a discarded draft leaves the profile unchanged | `@backend.eng` |
| CR-010 | Caps, `max_tokens`, 10/h per user per action, US$17 spend breaker, 8 in flight | backend.eng / devops.eng | fail closed | `AI_SPEND_CAP_USD=17` in Railway (O-5 screenshot of names, not values); query 1; `watch-alerts.sh` on "AI spend cap reached"; Anthropic workspace limit (O-4) | Breaker trips → AI off with fallback; operator decides whether to raise (no raise above the US$20 total) |
| CR-011 | Actor from the server session | backend.eng | fail closed | Smoke S-1: `/api/me/profile` 401 without a session | `@backend.eng` |
| CR-012 | Fairness framing | qa.eng | measured | `evals.md` EC-010 on Sonnet; no model or prompt swap during the demo | Swap-as-release (§7) |
| CR-013 | Decision log per model call | backend.eng | fail open, with alert | `model_traces` rows per AI request; `watch-alerts.sh` on `ALERT model trace` | `@backend.eng`; the JSONL file in `/srv/logs` is ephemeral, the table is the record |
| CR-014 | Publication only with an admin approval | backend.eng | fail closed | Smoke S-8: Pricing Workshop hidden until Ada approves | `@backend.eng` |
| CR-015 | Matching-only values never in reasons | backend.eng | fail closed per item | Query 4 `rank_only_leak`, `rank_only_leak_other` < 2% of raw items | `@backend.eng`, `@qa.eng` (EC-007) |
| CR-016 | Staff access to matching-only fields, logged | backend.eng | fail closed | Admin → Staff access log shows each view | `@backend.eng` |
| CR-017 | Attendee list only for confirmed attendance; code limits | backend.eng | fail closed | Smoke S-7: wrong code refused, `CAFE42` confirms | `@backend.eng` |
| DC-01 | Demo access code is the only gate (AR-1, OQ-A09) | devops.eng / operator | fail closed (unset code → nobody signs in) | Smoke S-2: wrong code refused; code entropy per §3 | Rotate `DEMO_ACCESS_CODE` |
| DC-02 | Supabase Data API off (SEC-004, AR-6) | devops.eng | fail closed | `deploy/smoke.sh`: anon REST request is not 200 | Turn it off again; never turn on without the RLS test |
| DC-03 | HSTS and security headers at the host (SEC-005) | devops.eng | n/a | `deploy/smoke.sh`: HSTS, CSP without `'unsafe-eval'`, XFO, nosniff on `/api/*` | `@devops.eng` (`vercel.json`), `@frontend.eng` (`next.config.ts`) |
| DC-04 | CORS limited to the frontend origin; Secure cookie | devops.eng | fail closed | `deploy/smoke.sh` CORS checks; browser devtools: `pc_session` HttpOnly, Secure, SameSite=Lax | Fix `ALLOWED_ORIGINS` / `COOKIE_SECURE` |
| DC-05 | Per-visitor wrong-code limit through the proxy (D-1) | devops.eng | fail open to a shared count if the header is lost | Post-deploy check V-1 (§8) | If shared: restart clears the in-memory counter; `@backend.eng` for a header fix |
| DC-06 | Container ≥ 1 GB, single replica, non-root (SEC-007, SEC-009) | devops.eng | n/a | Railway service metrics and settings (O-6); `railway.json` one replica in Singapore | Raise the limit; scale is not an option (in-memory state) |

### 5. Spend and rate posture

`aamad.config.yml` has no `spend` or `model` keys; the values below come from the SAD and the operator decisions.

- **Total cap**: in-app breaker `AI_SPEND_CAP_USD=17` (OQ-E07), counted from `model_traces` including in-flight reservations. App-side spend is bounded at about US$17.16 (cap plus one reservation), subject to the OQ-B05 input bound. Eval spend is outside the counter; together they stay under the US$20 total (OQ-01). Recorded spend so far: about US$0.08 across Build plus eval runs (US$1.47 for the §6.8 re-run); the operator's Anthropic console is the authority.
- **Backstop**: Anthropic workspace spend limit ≤ US$20 on a demo-only key (O-4, recommended by `security.md` §3 item 4; waiting for the operator).
- **Per-request ceilings**: reservation US$0.16 per suggestion and about US$0.045 per draft; `max_tokens` 3,000 and 1,500; at most 2 model calls per request (CR-005); 20 s per kickoff; mean targets US$0.05 and US$0.01 (EC-013, EC-014; measured US$0.035 and US$0.008).
- **Rate**: 10 Suggest and 10 Summarise per user per hour (OQ-A04); one request in flight per user and action; 8 in flight in total; crew `max_rpm` 30. Wrong demo codes: 10 per hour per visitor (D-1). Wrong event codes: 5 per hour per user (CR-017).
- **Model allowlist**: `claude-sonnet-5-5` only, `effort: low`, no temperature. Any change is a release under the swap-as-release rule (§7).
- **Abuse residual (AR-1)**: a code holder can rotate 11 personas and use up the cap. That turns AI off (fallbacks), never overspends.
- **Reseeding** keeps `model_traces` (D-2), so the counter survives `python -m app.seed --reset`. Never run `--wipe-traces` in production.

### 6. Observability

Built from `evals.md` §7. Per-request traces answer "why did this person see this?"; the aggregate view answers "is the system healthy?". Neither shows profile content.

**Per-request traces** (already written by the backend, CR-013): `model_traces` table in Supabase (durable) and `model-traces.jsonl` in `/srv/logs` (ephemeral; lost on each redeploy, which is accepted because the table is the record; OQ-B03). Fields: `trace_id`, `crew`, `task_id`, `model`, `effort`, `model_calls`, `schema_failures`, `stop_reason`, `outcome`, `fallback_code`, input and output id lists, `dropped` reason codes, `input_tokens`, `output_tokens`, `cost_usd`, `latency_ms`, `review_outcome`; the JSONL adds `blocked_calls`, `reserved_usd` and `late_settle` lines. `outcome = pending` is a reservation in flight. Every API response carries `x-trace-id`. Not yet written (evals.md §7 asks): `app_version` and `crewai` / `anthropic` versions — Future Work for `@backend.eng`; until then the Railway deployment id (commit SHA) attributes changes.

**Aggregate view** (dashboards):
- `/admin/metrics` in the app (funnel and AI health, synthetic label).
- `deploy/sql/ai-health.sql` (run in the Supabase SQL editor or `psql`): (1) spend vs the US$17 cap, (2) per-crew requests, mean and max cost, p50 and p95 latency, fallback %, schema failures, requests over 2 calls, (3) fallback codes, (4) drop reasons, (5) assistant review outcomes. Validated against an empty migrated schema on 2026-11-23.
- Railway service metrics: memory (expect well under 1 GB idle; watch scrypt bursts, SEC-007), CPU, restarts. Railway HTTP logs: status codes and latency per route.

**Alerts** (no paid alerting is assumed; to-confirm whether Railway Hobby offers log or metric alerts):

| Alert | Fires when | How it is watched in the demo window |
|-------|-----------|--------------------------------------|
| SEC-010 log strings | `ALERT model trace…`, `ALERT reservation could not be released…`, `ALERT late model-call settle failed`, `AI spend cap reached`, `AI in-flight cap reached`, `AI circuit breaker opened`, any `Traceback` | `deploy/watch-alerts.sh` tails `railway logs` and raises a desktop notification (A-12) |
| Total spend | ≥ 80% of the cap (US$13.60) | Query 1 before and after each demo session; Anthropic console usage notification (O-4) |
| Suggestion latency | p95 > 15 s over 20 requests (baseline 11.5 s) | Query 2 |
| Assistant latency | p95 > 10 s (baseline 3.8 s) | Query 2 |
| Suggestion cost | any request > US$0.08, or daily mean > US$0.05 (baseline 0.035) | Query 2 |
| Assistant cost | daily mean > US$0.01 (baseline 0.008) | Query 2 |
| Call count | any request with `model_calls > 2` | Query 2 |
| Fallback rate | > 5% of requests in a day | Query 2 and 3 |
| Leak drops | `rank_only_leak`, `rank_only_leak_other` or `faith_without_opt_in` > 2% of raw items | Query 4 |
| Busy fallbacks | `busy` / in-flight fallbacks > 5% of requests in an hour | Query 3 and the `AI in-flight cap reached` log line |
| Circuit breaker | opens at all | log line |
| Cost spike | daily cost > 150% of the 7-day average | Query 2 by day (post-demo) |
| Health | `/healthz` fails | Railway health check and restart policy (`ON_FAILURE`, 5 retries) |

**Business-KPI translation** (evals.md §7): precision@5 and suggestion fallback rate → requests sent per suggestion view; assistant accept and fallback rates → onboarding completion and profile completeness (AC-016); leak and faith drops → trust and opt-in rate (MN-004, MD-020); latency p95 → Discover drop-off; cost per request → runway under the US$20 cap. For the capstone these are read from `/admin/metrics` on synthetic data and claim no demand (MP-006).

**Change attribution**: model update (same `task_id`, step change in `stop_reason` / `schema_failures` / tokens / `model_calls`) → re-run evals, pin the earlier model; prompt or code change (new `task_id` or deployment) → compare with `evals.md` baselines; dependency drift (`crewai` / `anthropic` bump) → OQ-A03 transport check and EV-002 tests.

### Outcome Document

- **Before metric**: reconnection after an in-person event is manual and organiser-reported, with no measured baseline (MRD-v0 §2; SAD §10). There is no before-number to compare.
- **Auditable control**: the admin event-approval log (`event_approvals`, CR-014), the staff access log (`staff_access_log`, CR-016), and the per-request model traces (`model_traces`, CR-013), all in the production database; plus the gates in `qa.md`, `evals.md` and `security.md`.
- **Measurement owner**: the operator (project owner).
- **When the after metric will be recorded**: not applicable for the capstone (synthetic data, no real users, MN-008). It would be recorded only after a separately approved real-user pilot (PRD P2 gates, SAD §10), as the MD-016 funnel (directory opt-ins, requests sent per suggestion view, accepted connections, first follow-up reports) over the pilot's first 4 weeks against the organiser-reported baseline.
- **Reuse note**: the deploy shape (Vercel rewrite + one Railway container + Supabase with the Data API off), the spend breaker with reservations, `promote.yml`, `ai-health.sql` and `watch-alerts.sh` are reusable for any augmented-call MVP on this stack. Re-set the spend cap and alert thresholds per pilot (SAD Production Shape).

### 7. Rollback

**Model or prompt change rollback criterion** (written before any swap; SAD swap-as-release rule, evals.md §6.4). No model or prompt change is planned for the demo. Any change of `AI_MODEL_*`, `AI_EFFORT` or a `task_id` is a release: re-run the relevant evals first and **roll back if** relevance falls below 80% gold-set agreement (EC-001 < 0.80 or EC-002 < 80%), any eligibility, grounding, faith-leak or rank-only-leak case fails (EC-003 to EC-008 ≠ target), the fairness gap exceeds 10 points (EC-010), suggestion p95 > 15 s or assistant p95 > 10 s, or mean cost exceeds US$0.05 / US$0.01. Rollback is restoring the previous variable values in Railway (restart, no rebuild).

**Deployment rollback steps.**
1. **Backend**: Railway → service → Deployments → pick the last good deployment → *Redeploy* (or *Rollback*; to-confirm label). The image is reused; the pre-deploy migration step is a no-op when the schema is already at head. Migration `0004` (slice 1) cannot be downgraded once a connection has ended, earlier code shows ended connections as active, and code from before `0005` fails without the `follow_up_reports` table, so fix forward instead of rolling back past either.
2. **Frontend**: Vercel → Deployments → the previous production deployment → *Instant Rollback* (or *Promote to Production*). Note that `BACKEND_URL` is baked into each build.
3. **Kill switch for AI only**: remove `ANTHROPIC_API_KEY` in Railway (restart). Every AI request then returns the fallback and is traced (US$0). The rest of the app keeps working.
4. **Kill switch for the demo**: rotate `DEMO_ACCESS_CODE` and `SESSION_SECRET` (nobody new gets in, every session ends).
5. **Data**: `python -m app.seed --reset` restores the synthetic dataset and keeps `model_traces`, but deletes every journal note. Supabase daily backups are a Pro feature (to-confirm for the operator's plan); the data is synthetic and reproducible from the seed.
6. After a rollback, `production` is behind the rolled-back host state; fix forward on `main` and promote again. Never force-push `production`.

### 8. Live-deploy runbook

**Status: not started. Waiting for the operator's authorisation.** Operator actions (O-*) need the operator's accounts, payment methods or secrets. Agent actions (A-*) can be done by an agent once the operator has logged in to the CLIs in the agent's shell or handed over non-secret values (URLs, project ids). Secret values are typed by the operator directly into host dashboards and never pasted into chat or artifacts.

**Timeline**: deploy and smoke by Wed 25 Nov; fixes on 26 Nov; final reseed on **Fri 27 Nov evening (HKT)**; demo 28–29 Nov. The seed sets `CAFE42` valid until 4 days after seeding and the coffee morning 3 days before seeding, so seeding earlier than 25 Nov would expire the code before the demo ends.

**Phase 0 — before any account work**

| Step | Who | Action | Done when |
|------|-----|--------|-----------|
| A-1 | agent | Confirm host facts from official docs (Railway Singapore region id, Hobby RAM limit and price, `railway.json` keys `preDeployCommand` / `multiRegionConfig` / `sleepApplication` / `watchPatterns`; Vercel `regions` and `ignoreCommand` on Hobby; Supabase Data API toggle location and free-tier pausing). Update `railway.json` / `vercel.json` if a key differs | Each to-confirm item in Assumptions marked confirmed or corrected |
| O-1 | operator | Authorise the live deploy, commit this Deliver change set and SEC-015 (`14f39a8`) to `main`, and push (or authorise the agent to push) | `main` contains both |
| A-2 | agent | Wait for `ci` on that `main` commit; read failures. `frontend-visual` may fail on macOS font rendering (advisory) — report, do not update baselines | `backend`, `frontend`, `frontend-ui`, `live-smoke`, `security` green |

**Phase 1 — accounts and data (operator)**

| Step | Who | Action |
|------|-----|--------|
| O-2 | operator | **Supabase**: create a project in **Singapore (ap-southeast-1)**; strong DB password; MFA on the account. Settings → Data API → **turn the Data API off** (SEC-004). Copy the **Session pooler** connection string (port 5432). Keep the anon/publishable key aside only for the A-9 check |
| O-3 | operator | **Generate secrets locally** (never in chat): `openssl rand -hex 32` → `SESSION_SECRET`; `openssl rand -base64 24` → `DEMO_ACCESS_CODE` (≥ 20 chars). Store them in a password manager |
| O-4 | operator | **Anthropic**: create a demo-only workspace (or use one), set its **monthly spend limit ≤ US$20**, turn on usage notifications, create a demo-only API key in it. Record in deploy.md only "limit set: yes, amount" |
| O-5 | operator | **Railway**: sign up or log in (MFA), choose the Hobby plan, install the GitHub app for this repo only. New project → service from the repo, **Root Directory `backend`**, **config-as-code path `/backend/railway.json`**, **branch `production`**, enable "Wait for CI" if offered. Region: confirm Singapore. Generate a public domain. Enter variables (names in §3): `ANTHROPIC_API_KEY` (leave empty until A-8 if you want the CSP and smoke runs at US$0), `DATABASE_URL` (pooler URI with `postgresql+psycopg://` prefix and `?sslmode=require`), `SESSION_SECRET`, `DEMO_ACCESS_CODE`, `ALLOWED_ORIGINS` (fill after O-7), `AI_SPEND_CAP_USD=17`, `AI_MODEL_SUGGEST`, `AI_MODEL_ASSIST`, `AI_EFFORT=low`, `AAMAD_TARGET_RUNTIME=crewai`, `COOKIE_SECURE=true`, `FORWARDED_ALLOW_IPS=*` |
| O-6 | operator | Railway service settings: memory limit **≥ 1 GB** (SEC-007), one replica, app sleeping off. Then `railway login` in the agent's terminal and `railway link` to the project so A-steps can read logs and run commands |
| O-7 | operator | **Vercel**: log in (MFA), import the repo, **Root Directory `frontend`**, framework Next.js, **Production Branch `production`**. Env vars for **Production**: `BACKEND_URL=https://<service>.up.railway.app`, `NEXT_PUBLIC_API_MODE=live`. No deployment protection (OQ-A09). Note the production URL and put it in Railway `ALLOWED_ORIGINS` |

**Phase 2 — first deploy and checks**

| Step | Who | Action | Done when |
|------|-----|--------|-----------|
| A-2b | operator | **Before promoting slice 1** (or any release that adds migrations): (1) back up the Supabase database (`pg_dump` to a private place outside the repo); (2) check that `JOURNAL_KEYS` is set in Railway. **The migrations run without the key**: the pre-deploy step `alembic upgrade head` does not need it, but the new backend will not start without it. If it is missing, the old backend keeps running on the new database and Connections stays broken until the key is set and the service redeployed. (3) Promote at a quiet time: with migration `0005`, Connections fails for a few minutes while Railway and Vercel switch (not timed) | Backup file exists; key name listed in Railway; no demo under way |
| A-3 | agent (or operator) | Run `promote.yml` with the `main` SHA from O-1 (`gh workflow run promote.yml -f sha=<sha>`); needs the operator's `gh` login | `production` = that SHA; Railway and Vercel both start builds |
| A-4 | agent | Watch the Railway build and pre-deploy logs (`railway logs`): `alembic upgrade head` reaches `0006`; health check passes. Watch the Vercel build (`vercel` CLI if logged in, else operator) | Both deployments live |
| A-5 | agent | Seed once: `railway ssh -- python -m app.seed` (or `railway run` from `backend/`; to-confirm CLI form). Expect "seeded synthetic data" | Seed printed |
| A-6 | agent | `deploy/smoke.sh` with `FRONTEND_URL`, `BACKEND_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` (operator exports the key in the shell) | All PASS, including "anon REST refused" (closes SEC-004) and "CSP has no 'unsafe-eval'" |
| V-1 | agent + operator | **X-Forwarded-For check (D-1)**: the operator opens the Vercel URL on a phone (mobile data) and enters one wrong demo code; the agent reads the matching `POST /session/demo-access` line in `railway logs`. With `FORWARDED_ALLOW_IPS=*`, uvicorn logs the leftmost `X-Forwarded-For` (verified locally on the image: `203.0.113.7:0 - "GET /healthz"` for `X-Forwarded-For: 203.0.113.7, 76.76.21.9`). **Pass** if the logged address equals the phone's public IP; **fail** if it is a Vercel or AWS address (then the wrong-code count is shared by all visitors: record it, plan a backend restart if a lockout happens, and route a header fix to `@backend.eng`) | Address recorded in Audit as pass/fail (not the IP itself) |
| A-7 | agent | Production CSP in a browser: `LIVE_BASE_URL=<vercel url> DEMO_ACCESS_CODE=<from operator, env only> npm run test:live` — **after** `@qa.eng` makes the cookie-domain assertion in `tests-live/live.spec.ts:47` follow `LIVE_BASE_URL` (it expects `localhost` today). The same suite already runs on a production build in CI (`live-smoke`). It changes demo data, so the final reseed (A-11) is mandatory after it | 14 passed |
| A-8 | operator, then agent | Operator enters `ANTHROPIC_API_KEY` in Railway (restart). Agent confirms `/healthz` and a trace row on the next AI request | Key live |

**Phase 3 — smoke test list (on the deployed demo)**

| ID | Check | Expected |
|----|-------|----------|
| S-1 | `GET <backend>/healthz`; `GET <frontend>/api/healthz`; `/api/me/profile` without a session | 200, 200, 401 (`deploy/smoke.sh`) |
| S-2 | Sign-in: wrong demo code, then the right code → persona picker → Mei → Discover. Devtools: `pc_session` is HttpOnly, Secure, SameSite=Lax on the Vercel domain | Refused, then signed in |
| S-3 | Headers: CSP (no `'unsafe-eval'`), HSTS, X-Frame-Options DENY, nosniff on `/api/*`; CORS only for the Vercel origin | `deploy/smoke.sh` PASS |
| S-4 | Anon REST to Supabase refused | `deploy/smoke.sh` PASS (SEC-004 closed) |
| S-5 | Profile: Summarise on a short text → draft → Discard; profile unchanged | Draft shown, nothing saved (CR-009) |
| S-6 | **One Suggest** as Mei → AI cards with reasons, no self or unlisted people; one new `model_traces` row, cost ≈ US$0.01–0.04, `model_calls` ≤ 2 | Query 1 and 2 updated |
| S-7 | **CAFE42**: Grace → Events → Founders' Coffee Morning → *I was there* → wrong code refused → `CAFE42` confirms → reconnect opt-in → attendee list | Confirmed by code |
| S-8 | **Admin approve**: Ada → Admin → queue → approve Pricing Workshop → it appears under Events; a member opening `/admin` is refused | Approved, logged |
| S-9 | Railway metrics after the run: memory < 1 GB limit; no ALERT line in logs | Clean |

**Phase 4 — demo readiness**

| Step | Who | Action |
|------|-----|--------|
| A-9 | agent | Record smoke results, V-1 outcome, and Railway / Vercel deployment ids in this file's Audit (no secrets, no IPs) |
| A-10 | agent | Hand `@qa.eng` the deployed URL for the SAD §9 smoke journey and `test:live` re-run (qa.md G-08) |
| A-11 | agent | **Final reseed right before the demo** (originally Fri 27 Nov evening HKT; the deploy moved to Sat 28 Nov, so reseed after the smoke tests and `test:live`): `python -m app.seed --reset` via `railway ssh` (keeps `model_traces`; never `--wipe-traces`). Then S-1, S-2 and a read-only look at the coffee morning; do not consume S-7 or S-8 again before the demo |
| A-12 | agent | During the demo window: run `deploy/watch-alerts.sh`; run `deploy/sql/ai-health.sql` before and after each session (query 1 spend < US$13.60) |
| O-8 | operator | Share the demo code only with viewers, out of band. Do not rotate `SESSION_SECRET` during the window (it logs everyone out). Check the Supabase project is not paused the day before (free tier pauses inactive projects; to-confirm) |
| O-9 | operator | After the demo: revoke the Anthropic key, rotate or remove `DEMO_ACCESS_CODE`, and decide whether to keep or delete the Railway, Vercel and Supabase projects |

### Future Work

- Monitoring: hosted log alerting or a log drain (Railway Pro, Better Stack or similar) instead of `watch-alerts.sh`; `app_version` and dependency versions in traces; a dashboard page built from `ai-health.sql`.
- Autoscaling and multi-region: not possible until drafts, the circuit breaker and the per-process slot cap move out of process memory (SAD §7).
- Base images pinned by digest (SEC-009 remainder); Dependabot or Renovate for Actions and images.
- Request-body size limit at a proxy in front of the backend (SEC-013); the backend is directly reachable on its Railway domain.
- Turn off `/docs`, `/redoc` and `/openapi.json` in production (SEC-011; needs a small backend setting, `@backend.eng`).
- A shared secret header from Vercel to the backend so the backend can refuse direct traffic and trust `X-Forwarded-For` (AR-3).
- Server-side session revocation (SEC-006); admin-action log (SEC-008); scrypt per-user lock (SEC-007).
- Custom domain with HSTS preload; IaC for Supabase settings; enterprise IAM and SSO.
- Eval job in CI as `workflow_dispatch` with a budget input (evals.md §8); Firefox and WebKit projects (qa.md G-04).

## Sources

- `project-context/1.define/sad.md`: Pattern Decision, Model and Context Strategy (swap-as-release), Control Register CR-001 to CR-017, Production Shape, §2, §4, §5, §7, §8, §9, §10, OQ-A02, OQ-A04, OQ-A05, OQ-A06, OQ-A09.
- `project-context/1.define/prd.md` v1.2 (§1, MN-008, MP-006).
- `project-context/2.build/qa.md` (§1 verdict, §8 G-02 to G-08, §9), `evals.md` (verdict, §6.4, §6.7, §6.8, §7, §8, OQ-E07), `security.md` (verdict, §1, §2 SEC-004 to SEC-015, §3 checklist, §4, §5 AR-1 to AR-6), `ux-review.md`, `integration.md` (§1, §2, D-1, D-2, observations), `backend.md` (§9, Assumptions, OQ-B03, OQ-B05), `frontend.md` (§10, For `@devops.eng`), `setup.md` (§4 to §6).
- Code and config read: `backend/Dockerfile`, `backend/.dockerignore`, `backend/.env.example`, `frontend/.env.example`, `backend/app/{main,settings,seed}.py`, `backend/app/api/routes/session.py` (`_visitor`), `backend/app/ai/controls.py` (log strings, reservation; read only), `backend/app/db/models.py` (`ModelTrace`), `backend/migrations/env.py`, `backend/migrations/versions/0001_initial_schema.py` (`model_traces`), `frontend/next.config.ts`, `frontend/package.json`, `frontend/playwright*.config.ts`, `frontend/tests-live/live.spec.ts`, `docker-compose.yml`, `.github/workflows/ci.yml`, uvicorn 0.54.0 `ProxyHeadersMiddleware`.
- Main-session message 2026-11-23: SEC-015 fix committed as `14f39a8`; minimum deploy commit.
- `.claude/rules/delivery-workflow.md`, `aamad-core.md`, `adapter-crewai.md`, `.claude/templates/deploy-template.md`, `aamad.config.yml`.

## Assumptions

- **To-confirm host facts (A-1; not checked against official docs in this run):** Railway region id `asia-southeast1-eqsg3a`; Hobby plan RAM per service ≥ 1 GB and usage pricing; `railway.json` keys `preDeployCommand`, `multiRegionConfig`, `sleepApplication`, `watchPatterns` (and whether the pattern is relative to the repo or the root directory); config path `/backend/railway.json` with Root Directory `backend`; Railway CLI `logs --service` and `ssh` forms; Railway alerting on Hobby. Vercel `regions: ["sin1"]` on Hobby, `ignoreCommand` exit-code semantics (0 = skip), `vercel.json` headers applying to Next.js rewrites, and whether Vercel forwards the visitor in `X-Forwarded-For` on an external rewrite (checked by V-1). Supabase Data API toggle location, free-tier pausing, session-pooler host form, backups on the operator's plan. Render and Fly.io plan facts in the comparison table.
- Hosting target: Railway (backend, Singapore), Vercel (frontend), Supabase (Singapore). Ports: container `$PORT` (8000 default); HTTPS 443 at both edges. Health check: `GET /healthz`.
- Railway outbound IPv6 is not assumed, so `DATABASE_URL` uses the Supabase session pooler (IPv4, port 5432, session mode keeps psycopg prepared statements working).
- The container needs no persistent volume: `model_traces` in Supabase is the durable trace; `/srv/logs` is ephemeral.
- One replica is required (in-memory drafts, breaker and slots). A redeploy drops unsaved drafts and resets the breaker and the wrong-code counters; the spend and AI rate limits survive (database-backed).
- The Dockerfile change was checked offline: an image layered on the existing local `peers-backend:local` with the new user, `PATH`, `TRACE_LOG_DIR` and `CMD` started as uid 10001 on `PORT=8123`, served `/healthz`, found `uvicorn` and `alembic` on `PATH`, could write `/srv/logs` and could not write `/srv/app`; uvicorn logged the leftmost `X-Forwarded-For` with `FORWARDED_ALLOW_IPS=*`. A clean `docker build` of the real Dockerfile was not run (it pulls the base image and packages); the CI `backend` job builds it.
- The CI workflows were validated as YAML only; they have not run on GitHub. `deploy/sql/ai-health.sql` ran without error on an empty migrated throwaway database (created and dropped); `deploy/smoke.sh` and `watch-alerts.sh` were syntax-checked only.
- `ux-review.md` is present, so no UX gap is recorded.
- Seed data is synthetic (MN-008); `CAFE42` is the demo event code; seed dates are relative to the seed time.

## Open Questions

- **Live deploy authorisation (operator):** not given yet. Deployment status: **not deployed**. Config and runbook are complete.
- **Anthropic workspace spend limit (O-4):** set, on which workspace, and at what amount? Recommended ≤ US$20 on a demo-only key. Not blocking.
- **SEC-015 verification:** `14f39a8` is after `security.md` and `evals.md`. Should `@security.eng` re-check it and `@qa.eng` add the SEC-015 words to EC-006 (both recommended in `security.md`) before the demo? Not blocking for Deliver config.
- **`tests-live/live.spec.ts:47`** asserts the cookie domain is `localhost`, so `test:live` fails on the deployed URL. `@qa.eng` or `@integration.eng`: compare with `new URL(baseURL).hostname`. Until then the production-CSP check runs in CI (`live-smoke`).
- **D-1 outcome (V-1):** if Vercel does not forward the visitor address, accept a shared wrong-code count for the demo (restart clears it) or ask `@backend.eng` for a fix?
- **Visual job on macOS:** keep advisory, or have the operator approve Linux baselines via `*update-visual-baselines` so it can run on ubuntu as a blocking job? Private-repo macOS minutes cost 10× (to-confirm whether the repo is public).
- **`frontend-ui` runtime:** `test:ui` plus `test:a11y` on a 2-core runner may take 10+ minutes; split into two jobs if it is too slow (qa.md recorded a one-off 24.7 min flake locally).
- **gitleaks-action** needs a free licence key only for organisation-owned repos (to-confirm the repo owner type).
- **Spec drift (for `@system.arch`, not patched):** SAD §4 lists `NEXT_PUBLIC_API_BASE_URL` as the only frontend variable (code uses `BACKEND_URL` and `NEXT_PUBLIC_API_MODE`); the backend adds `FORWARDED_ALLOW_IPS` (deploy-only); SAD Production Shape stores traces "as JSON lines under `project-context/2.build/logs`", while production keeps them in `model_traces` with an ephemeral JSONL copy; CR-010 "Operator alerted when the breaker trips" is met by a log watcher, not a pushed alert; OQ-A05 is now decided (Railway).

## Audit

- 2026-11-23T13:30Z — persona: `devops-eng` — actions: `*prepare-release`, `*define-deploy`, `*configure-cicd`, `*document-deploy` — output: `project-context/3.deliver/deploy.md` (temp file then rename) — runtime resolved: **`crewai`** (`.env.example` `AAMAD_TARGET_RUNTIME=crewai`, matches `aamad.config.yml` `runtime.target`) — `project.mode`: greenfield — `crew.autonomy`: not set.
  - Gate check: qa.md pass; evals.md pass (incl. §6.8 re-run); security.md go with the §3 checklist; ux-review.md present. Minimum deploy commit `14f39a8` (main-session message).
  - Decisions recorded (operator, not reopened): SAD §5 topology; Supabase Singapore (OQ-A06); demo code only, no Vercel protection (OQ-A09); `AI_SPEND_CAP_USD=17` (OQ-E07); Data API off (SEC-004); HSTS at the host; deadline 28–29 Nov 2026. Decided here: backend host Railway (OQ-A05).
  - Files written: `backend/Dockerfile` (non-root user, `PATH`, `TRACE_LOG_DIR=/srv/logs`, `$PORT`), `backend/railway.json` (new), `frontend/vercel.json` (new), `.github/workflows/ci.yml` (added `frontend-ui`, `frontend-visual`, `live-smoke`, `security`), `.github/workflows/promote.yml` (new), `deploy/smoke.sh`, `deploy/watch-alerts.sh`, `deploy/sql/ai-health.sql` (new), `docker-compose.yml` (`TRACE_LOG_DIR: /srv/logs` for the non-root image), `backend/.env.example` (commented `FORWARDED_ALLOW_IPS`). No application logic changed; `backend/app/ai/**` and tests not touched.
  - Local checks: offline image test (layered on `peers-backend:local`, `--network none`, container and image removed afterwards); `ai-health.sql` on throwaway database `peers_deploycheck` (created, migrated, dropped). The operator's :8000, :3000 and database `peers` were not touched.
  - No deploy, no account creation, no push, no commit, no external API call. Model calls: 0. Spend: US$0. Prompt Trace: not applicable (no prompt authored or run). Secrets: none read or written.
- 2026-11-23T13:45Z — persona: `devops-eng` — action: `*document-user-guide` — output: `project-context/3.deliver/user-guide.md`.
- 2026-11-23T13:45Z — persona: `devops-eng` — action: `sync-docs` — proposal prepared (5 descriptive items in `setup.md`, `frontend.md`, `backend.md`; 5 spec-drift items listed under Open Questions). **Not applied**, waiting for operator approval.
- 2026-11-29 — main session — live deploy log: production promoted to 97169aa via promote.yml; Railway backend up (health ok, /me 401, /docs 404, personas 403); Supabase password rotated after exposure in chat (old password verified rejected); production seeded (`app.seed`, operator ran locally against the Supabase URL). Vercel project created (root `frontend`); first build from `main` correctly skipped by `ignoreCommand`; a fresh promotion is needed so Vercel sees a push to `production`.
- 2026-11-29 — main session — **Live deploy evidence (status: deployed, demo-ready).**
  - URLs: frontend `https://fde-circles-events-hk.vercel.app` (Vercel, Production, `sin1`; old `aamad-capstone-kappa.vercel.app` removed, 404); backend `https://aamad-capstone-production.up.railway.app` (Railway, Southeast Asia, 1 replica). `production` branch at `936ddf2` via `promote.yml` after green CI (contains `14f39a8` and the commit-before-response fix `97169aa`).
  - Checks by agent (curl): S-1 `/healthz` ok via backend and via the Vercel `/api` proxy; gated `/me/profile` 401; `/session/personas` without code 403; `/docs` and `/openapi.json` 404 (SEC-011); frontend headers present: HSTS, CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy (SEC-005 live); CORS allows only `https://fde-circles-events-hk.vercel.app`, a foreign origin gets no allow-origin header.
  - Checks by operator: signed in with the production `DEMO_ACCESS_CODE` as Ada (Admin); Discover → Suggest for me as Mei returned AI cards (A-8, live model call).
  - Data: production seeded once with `python -m app.seed` (operator, locally against the Supabase session pooler URL from the clipboard). Supabase DB password rotated after it was pasted in chat; old password verified rejected.
  - Not yet done / optional: read-only `test:live` against production; V-1 (visitor IP in Railway logs for a wrong code); anon REST refused check for SEC-004 (Data API was switched off in the dashboard, not yet probed); Railway memory ≥ 1 GB and Hobby plan (account was on the trial when configured; operator to confirm).
  - After the demo (O-9): revoke the demo Anthropic key, rotate `DEMO_ACCESS_CODE`, keep the Supabase free project active or it pauses after about a week.
- 2026-11-29 — persona: `backend-eng` — action: `sync-docs` — operator approved all 12 descriptive updates for PRD v1.3 slice 1 (journal, `JOURNAL_KEYS`, migration `0004`).
- 2026-11-30 — persona: `frontend-eng` — action: `sync-docs` (operator-approved) — steps A-4 and rollback 1. Source: migration `0005`.
- 2026-11-30 — persona: `frontend-eng` — action: `sync-docs` (operator-approved) — step A-2b: backup, and the migrations running without `JOURNAL_KEYS`. Source: `backend/railway.json`, `backend/migrations/env.py`.
- 2026-11-30 — main session — live deploy log: slice 1 promoted (`7283440452913477052306be7ccbedde5f4da2a7`, promote run 46434209270, operator-approved, backup skipped by the operator because the data is synthetic). `production` moved about 22:00:40 HKT; Vercel finished 22:01:10; Railway finished 22:02:36. Measured without a session: the backend switched from old to new between 22:00:43 and 22:02:38, health checks answered 200 throughout, and the live frontend serves the new screens. An earlier run (46434096891) was refused because the agent mistyped the commit id; nothing moved. Not checked: anything behind sign-in.
- 2026-11-30 — personas: `backend-eng`, `frontend-eng` — action: `sync-docs` — operator approved all six items for slice 2 (migration `0006`, test count, `card-actions.tsx`, Discover opens on One at a time). Spec drift left for `@system.arch`: `sad.md` status line and `users.avatar`.
- 2026-12-02 — main session — live deploy log: slice 2 promoted (`c881c04d39013a68552724f4204bdc6513700790`, PR #6, promote run 46782492487, operator-approved). **A-2b backup skipped by the operator**, as for slice 1 (synthetic data; migration `0006` only adds `users.avatar`). Before that, `frontend-visual` got no macOS runner three times ("not acquired by Runner … after multiple attempts"), so `ci` on `c881c04` stayed red for about 17 hours with no test failing; attempt 4 passed at 08:45 HKT. `production` moved 08:52 HKT; GitHub shows Vercel and Railway (`aamad-capstone-production`) deployments of `c881c04` as successful. Checked by agent without a session: `deploy/smoke.sh` all PASS (Supabase check skipped, no key in the shell); `/avatars/01.webp` returns 200, `image/webp`, `Cache-Control: public, max-age=86400` with all six security headers incl. HSTS (QA-011 on the host); pages keep `max-age=0`. For about 30 s during the switch Vercel's edge served a cached 404 for the new pictures. Not checked: Railway's migration log (no CLI here; a successful deploy implies the pre-deploy `alembic upgrade head` passed), anything behind sign-in, `test:live` on the host.
- 2026-12-04 — main session — live deploy log: compact Discover filters promoted (`46ef34422189f8409fda3a430a3f3c8fc038eabf`, PR #8, ux.md §13, promote run 47275937450, operator-approved) at about 13:43 HKT, after `ci` on `46ef344` passed all six jobs (run 47264149821). Frontend only, no migration, so A-2b did not apply. GitHub shows Vercel's deployment of `46ef344` as successful; Railway reported "No deployment needed - watched paths not modified". Before that, PR #8's `frontend-visual` failed twice on one capture (`discover-one-everyone`, laptop): the sticky rail was drawn where the page was scrolled; fixed in the test (`e1162ac`, operator-approved baselines). Checked by agent without a session: `deploy/smoke.sh` all PASS (Supabase check skipped); pictures keep `Cache-Control: public, max-age=86400`. Not checked: the new filter bar on the host (it loads only behind sign-in), anything else behind sign-in.
- 2026-12-07 — main session — live deploy log: landing page promoted (`8acb8397558a39953c3c4ffeb12fbc77c3d37a42`, PR #10, FR-042, ux.md §14, promote run 47848577446, operator-approved) at about 23:00 HKT, after `ci` on `8acb839` passed all six jobs (run 47748072962). Frontend only, no migration, so A-2b did not apply. GitHub shows Vercel's deployment of `8acb839` as successful; Railway reported "No deployment needed - watched paths not modified". Checked by agent without a session: `deploy/smoke.sh` all PASS (Supabase check skipped); a signed-out visit to `/` shows "Your people are already here.", *Ask to connect* gives the "This preview sends nothing" message, and the page's only API call is `GET /api/session` (UX-070). Not checked: signing in from the landing page and the signed-in redirect to Discover on the host (needs the access code), anything else behind sign-in.
