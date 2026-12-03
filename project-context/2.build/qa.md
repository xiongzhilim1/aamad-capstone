# QA — Peers & Circles (capstone MVP)

QA epic by `@qa.eng` (`*qa`, with `*test-unit`, `*test-integration`, `*test-visual`, `*verify-flow`, `*log-defects`, `*future-work`). It verifies the current build against PRD v1.2 (Must do / Must not / Must prove), the acceptance criteria AC-001 to AC-023 in `system-description.md`, SAD §9 and the Control Register, and ux.md UX-001 to UX-023. AI quality (MP-003, MP-007, EC-001 to EC-014) is **not** judged here: it belongs to `*run-evals` → `evals.md`, which passed on 2026-11-22 (§7 rows cite it).

## 1. Verdict

**Ready for Deliver from the QA gate, with the scoped known gaps in §8. No defect is open (QA-004 fixed 2026-11-22, §5.4).** Every automated suite is green (re-run 2026-11-22 after the event-code hashing change and the spec sync). The end-to-end demo journey (MP-004 / AC-014) now has a scripted test and passed both in-process and through the real proxy, backend and Postgres, including one real model call. Every access and privacy boundary in MP-001 / MP-002 passed in the automated suite and in an independent black-box probe through the proxy. No defect blocks the demo.

**Follow-up 2026-11-22 (operator-approved).** QA-001 is **resolved**: the seeded code `CAFE42` now works when the seed and the server run with different `SESSION_SECRET`s, and a rotated code survives a restart with the secret unset (§5.5). QA-002 is **closed** by operator decision; QA-003 is **resolved** by the spec sync. A new automated accessibility scan (axe-core, WCAG 2.0/2.1 A and AA, 48 screen states × 3 viewports, §5.4) found **no critical violations and one serious one**: on Discover, while Suggest is running, the dimmed "Earlier results" cards fall to 3.91:1 text contrast (QA-004, `@frontend.eng`). It affects a transient waiting state only, so it does not block the demo, but it is a WCAG 1.4.3 failure and should be fixed before Deliver if time allows.

**Follow-up 2026-11-22 (operator decisions and approved doc sync).** QA-004 is **fixed**: `@frontend.eng` changed `discover.tsx` so earlier results keep full contrast inside a dashed frame, and the `KNOWN` allowlist in `tests/a11y.spec.ts` is empty. Re-verified by `npm run test:a11y`: 144 passed, 0 violations of any impact (§5.4). AC-015, MP-003 and MP-007 move from pending to **pass**, with `evals.md` as evidence (Sonnet 5.5 passed every gated criterion).

Deliver gates outside this epic: `evals.md` exists and passes (`quality.require_evals`). EV-001 to EV-003 were fixed by `@backend.eng` (commit 69f97dd) and verified by the targeted eval re-run on 2026-11-22 (`evals.md` §6.8: all re-run criteria pass, no rollback criterion fired). `security.md` is required (`security.require_security_assessment`). Production `AI_SPEND_CAP_USD` will be 17 (evals.md OQ-E07, `@devops.eng`).

**PRD v1.3 slice 1 and the catch-up log, 2026-11-30 (branch `slice-1-journal`): ready for merge from the QA gate.** EC-026 (journal privacy suite) passes 100%. No open defect above Low; QA-006 is Low and open. See §11. The operator accepted the Catch-ups section (`ux-review.md`).

**PRD v1.3 slice 2, 2026-12-01 (branch `slice-2-discover`, code of `8aed670`): no-go for the pull request until QA-007 is fixed or the operator accepts it.** Everything else passes. QA-007 is Medium: on a production build *Not now* can start link prefetches, so "no request is sent" (AC-042, UX-056) does not hold as written. The fix is small and was tried on a scratch copy. QA-008 to QA-010 are Low. See §12.

**Re-check 2026-12-01 (code of `9e1f40d`): QA-007 is fixed. Still no-go for the pull request until QA-011 is fixed or the operator accepts it.** QA-011 is Medium: in Safari's engine *Not now* can request the next card's picture, so "no request is sent" (AC-042) fails there. The first pass ran Chromium only and missed it. A cache header fixed it on a scratch copy. See §12.1.

**Re-check 2026-12-01 (code of `5d83cb1`): go for the pull request.** QA-011 is fixed. QA-006 and QA-008 to QA-010 stay open (Low). After deploy, `@devops.eng` confirms the host sends the picture header (`test:live` checks it). See §12.2.

**Re-check 2026-12-01 (code of `0a14d14`): the go above was withdrawn when CI failed on UX-060 and UX-061 (QA-012 Medium, QA-013 Low). Both are fixed; go again once CI is green.** This re-check was run by the session that built the fix, so it is not independent. See §12.3.

**Compact filters, PR #8, 2026-12-02 (code of `4bcfdda`): go for the pull request once CI is green.** No defect above Low; QA-014 is new, QA-015 and QA-016 were there before. The bar is taller than §13 asks, as the builder reported; the operator chose to keep *Show* in it. Run in the builder's session, so not independent. See §12.4.

## 2. Test environment

| Item | Value |
|------|-------|
| Runtime | `crewai` (env `AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml`); crewai 1.15.41, anthropic 0.73.0 |
| Backend | Python 3.12.13, FastAPI, Postgres 16 (docker compose `db`) |
| Frontend | Next.js 16.4.6, Playwright 1.65.1, Chromium headless shell; viewports 375 × 812, 768 × 1024, 1280 × 800 |
| Mock UI runs | `next dev -p 3150` started by Playwright (mock API) |
| Live runs | An **isolated QA stack**: database `peers_qa` (created, migrated, seeded, then dropped), backend `uvicorn :8001`, `next dev -p 3200` in live mode (`BACKEND_URL=http://localhost:8001`). The operator's backend on :8000, frontend on :3000 and database `peers` were not touched, reseeded or rebuilt; `next build` was not run |
| Accessibility scan | `@axe-core/playwright` 4.14.0 (axe-core 4.14.0), devDependency pinned exactly, operator-approved 2026-11-22; tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` |
| Model | `claude-sonnet-5-5`, `effort: low`, no temperature, `max_tokens` 3,000 (suggestions); the backend was started without `ANTHROPIC_API_KEY` for every run except the one journey run in §5.2 |

## 3. Results summary

**Re-run 2026-11-22** (after migration `0003` salted event-code hashing, the PRD/SAD/ux.md spec sync and the new a11y spec):

| Suite | Command | Result |
|-------|---------|--------|
| Backend lint | `uv run ruff check .` / `ruff format --check .` | passed / 66 files formatted |
| Backend types | `uv run mypy app` (strict) | passed, 46 files |
| Migrations | `uv run alembic check` (against `peers` at `0003`, read-only) | no drift |
| Backend tests | `uv run pytest -q` | **93 passed** (includes the 3 new QA-001 tests from `@backend.eng`) |
| Frontend lint / types | `npm run lint` / `npx tsc --noEmit` | passed / passed (includes `tests/a11y.spec.ts`) |
| UI functional (mock) | `npm run test:ui` | **128 passed, 4 skipped**. Note: the first run of the day had 5 failures in `create-circle.spec.ts` (tablet) and took 24.7 min, right after the QA live `next dev` on :3200 was stopped; an immediate re-run with no change passed in 1.6 min. Recorded as an environment flake (slow dev-server compile), not reproduced; see Open Questions |
| Visual regression (mock) | `npm run test:visual` | **33 passed**; no baseline written or changed |
| Accessibility (mock) | `npm run test:a11y` (new script) | **144 passed** (48 states × 3 viewports); gate = no serious or critical violation; the one known serious finding (QA-004) is annotated, not failed. **QA-004 re-check (later on 2026-11-22):** 144 passed, 0 violations, `KNOWN` empty (§5.4) |
| Live smoke (real stack) | `npm run test:live` (`LIVE_BASE_URL=http://localhost:3200`, seed and server on different `SESSION_SECRET`s) | **14 passed** first time, including #11 `CAFE42` |
| QA-001 probe | scratchpad script through `:3200/api` | 6 / 6 checks as expected (§5.5) |

**Original run 2026-11-21:**

| Suite | Command | Result |
|-------|---------|--------|
| Backend lint | `uv run ruff check .` / `ruff format --check .` | passed / 65 files formatted |
| Backend types | `uv run mypy app` (strict) | passed, 46 files |
| Migrations | `uv run alembic check` (against `peers`, read-only) | no drift |
| Backend tests | `uv run pytest -q` | **90 passed** (89 existing + 1 new journey test); route-coverage check passed (every one of the 75 operations has a 2xx test) |
| Backend coverage | `uv run --with pytest-cov pytest --cov=app` | **96% statements** (3,126 stmts, 140 missed); see §6 |
| Frontend lint | `npm run lint` | passed |
| Frontend types | `npx tsc --noEmit` | passed |
| UI functional (mock) | `npm run test:ui` | **128 passed, 4 skipped** (the keyboard-only specs run at 1280 only, by design) |
| Visual regression (mock) | `npm run test:visual` | **33 passed**; no baseline written or changed |
| Live smoke (real stack) | `npm run test:live` (`LIVE_BASE_URL=http://localhost:3200`) | **14 passed** (second run; the first run's one failure was a QA setup error that exposed QA-001) |
| MP-004 journey, in-process | `tests/test_e2e_journey.py` | passed |
| MP-004 journey, through the proxy | scratchpad script, real backend + Postgres + 1 model call | **21 / 21 steps passed** |
| Black-box access probe | scratchpad script through `:3200/api` | **54 / 56 checks passed; the 2 failures were a probe bug** (substring "Chris" matched "Christian"); re-checked by name: Chris, Tom, Nina, Ada absent |

## 4. Unit

Pure-function and rule-level checks run inside `pytest` (stand-in crew, no model).

| Area | Tests | Result | Traces to |
|------|-------|--------|-----------|
| W08 suggestion guardrail: bad or duplicate ids, uncitable or rank-only fields, faith reason without both opt-ins, reason > 35 words, > 10 items | `test_guardrails.py` | passed | CR-006, CR-007, CR-015, AC-007, AC-008 |
| W22 draft guardrail: untraceable tags, faith/health/family evidence, summary drift | `test_guardrails.py` | passed | CR-007, MN-014, AC-018 |
| Cost arithmetic from `usage`; request hook adds `effort`, strips temperature | `test_ai.py` | passed | CR-010, CR-013, SAD OQ-A03 |
| Crew config refuses to boot with tools, delegation or `max_iter` > 2 | `test_ai.py::test_cr008…` | passed | CR-008, adapter controls |
| Funnel metrics against hand counts on seed | `test_circles_and_admin.py::test_mp005…` | passed | MP-005, AC-013 |
| OpenAPI file current; one error envelope; no booking or payment path | `test_contract.py` | passed | MN-009 |
| Seed reset keeps `model_traces` | `test_seed.py` | passed | integration D-2 |

## 5. Integration

### 5.1 API against real Postgres (pytest)

`backend/tests/` runs every scenario through the HTTP app with a cookie session per persona, on a database (`peers_test`) migrated by Alembic and reseeded for each test. Files and the ACs they carry are listed in `backend.md` §8; all 90 pass. Highlights relevant to the demo: the publication gate is checked on 17 event endpoints × 2 unpublished events × 3 personas (AC-006); forged, tampered and missing cookies and an `actor_id` in body, query or header (MN-011); staff access fails closed when the access-log write fails (CR-016); the 6th wrong event code in an hour is refused, also behind the proxy per visitor (AC-022, D-1).

**New in this epic: `backend/tests/test_e2e_journey.py`** (test-only; no application code changed). The organiser drafts and submits a new event → it is invisible to a participant by list and URL → the admin approves and the log records admin, time and decision → three register → the event happens (dates moved into the past) → the organiser confirms two → the registered-only person cannot opt in → both opt in and see each other, never the non-attendee, and directory consent is unchanged → AI suggestions (stand-in crew) include the peer and write nothing → request; sender cannot accept, a third party gets 404, the recipient accepts with no contacts shown → one-sided share shows nothing, mutual share shows both, an outsider gets 404 → the follow-up report is counted once → ask to join Founders' Table, a member only after the facilitator approves.

### 5.2 Through the proxy on a real stack (`*verify-flow`)

**MP-004 journey, real model.** The same journey as a script against `http://localhost:3200/api` (Next.js rewrite → backend :8001 → Postgres `peers_qa`), with the API key enabled for this run only. 21 of 21 steps passed. The AI step returned `status: ok` in **4.8 s** with 4 people and 1 circle, none of them self, unlisted or the admin; every item had a reason and cited fields; no reason mentioned faith (Dee has no faith opt-in). Trace: `suggest_v1`, 3,542 input / 378 output tokens, `end_turn`, nothing dropped, **US$0.0126**. One sample: it shows that the path works, not that the model is good (that is EC-001 to EC-014 in `evals.md`).

**Black-box access probe** (no model key; 56 checks; scratchpad script): 401 without a session on gated routes; a forged cookie is rejected; persona choice needs the demo code; `actor_id` in body is 422 and an actor in header or query is ignored (admin area still 403); a participant cannot decide an event; the submitted and draft events are absent from the upcoming and past lists and 404 on detail, reconnect and attendance for three personas; unlisted Tom, Nina and Chris are absent from directory and Discover for Sam; Mei and Ken are hidden from each other and Ken's request to Mei is refused; no contact field appears in requests or the directory; four outsiders including the admin get 404 on another pair's connection and follow-up; Mei's *Private: matching* challenges are absent from her cards; an organiser, the facilitator of another circle, and a facilitator asking about a non-member are all refused matching fields, while Felix reading his member Mei succeeds and is logged; a third party cannot accept a request; Suggest with no key returns 200 fallback with filter results; venues with unknown capacity return null and all are synthetic; five wrong codes are refused, the sixth and even the right code are then 429, and the locked-out user gets no attendee list; admin metrics are labelled synthetic.

### 5.3 Live smoke suite (`frontend/tests-live/live.spec.ts`)

14 passed on a freshly seeded `peers_qa`, AI in fallback (US$0): sign-in and cookie flags; sign-out; onboarding 1 → 4 ending not listed; profile save and reload; assistant fallback branch; Discover filter and Suggest fallback; accept a request and share contacts; ask to connect; ask to join and facilitator approval; register and unpublished event not found; *I was there* with a wrong then right code, then the reconnection list; admin approves; member refused from `/admin`; admin creates a circle naming Felix.

### 5.4 Accessibility scan (`frontend/tests/a11y.spec.ts`, `npm run test:a11y`)

New in this follow-up. axe-core 4.14.0 runs on the whole document (open sheets and dialogs included) after each screen settles, against the mocked API, at 375, 768 and 1280. The test fails on any `serious` or `critical` violation not listed in its `KNOWN` map (each entry names a defect ID); every result, including `minor` and `moderate` ones and axe's "incomplete" (needs a human) items, is written to `frontend/test-results/a11y/<viewport>--<screen>.json` and attached to the test. It is a separate script, not part of `test:ui`, so it can run as its own CI job and a known defect does not hide a functional failure.

Screens (48 states): sign-in (code step, persona step); onboarding 1–4 and the step-3 assistant draft (Tom); Discover default, AI results, slow, unavailable, timeout, rate-limited, no candidates (Mei); profile, assistant draft, assistant fallback (Mei); connections list (Mei); a connection page (Sam ↔ Lily); circles list (Mei, Ada); circle page as member (Mei), non-member (Ken), facilitator (Felix) plus the Private: matching dialog and Applicants tab, admin (Ada) plus Settings tab; `/circles/new`, the facilitator picker, and the refusal for Mei; events list (Mei); event page as confirmed attendee (Mei), unconfirmed (Ken), the *I was there* sheet (Ken), and not found; host list, new event form, host event Event / Attendance / Co-hosts tabs (Olivia); admin Event queue, Reports, Venues, Roles, Staff access log, Metrics (Ada), and the admin refusal for Mei.

| Impact | Count | Finding |
|--------|-------|---------|
| Critical | 0 | — |
| Serious | 1 rule on 1 state (3 viewports) | `color-contrast` (WCAG 1.4.3) on `discover-slow`: while Suggest runs, the "Earlier results" grid is wrapped in `opacity-80` (`frontend/app/(app)/discover/discover.tsx` line 253). Muted text `#5c6270` becomes `#7c808a` on `#fefefc` = **3.91:1** (37 nodes: card meta, "Looking for:", "Meets", "From your filters"), and the success-green text becomes `#588763` = **4.10:1** (1 node). Needs 4.5:1. The cards stay interactive (ux.md: filters still work while you wait), so the inactive-component exception does not apply. Logged as **QA-004** |
| Moderate | 0 | — |
| Minor | 0 | — |

**QA-004 re-check (2026-11-22, after the `@frontend.eng` fix).** `discover.tsx` no longer uses `opacity-80`. The earlier results sit in a section with `aria-busy="true"` and a dashed border, at full text contrast. The `KNOWN` map in `tests/a11y.spec.ts` is empty. `PW_PORT=3150 npm run test:a11y`: **144 passed**, and the per-screen JSON shows **0 violations of any impact** on all 144 screen-viewport pairs, including `discover-slow` at 375, 768 and 1280. The first attempt had 138 passed and 6 failed at 375. All 6 failures were Playwright `ENOENT` errors writing trace files under `test-results/.playwright-artifacts-*` when the browser context closed, not axe findings. One unchanged re-run passed all 144. The 9 "needs review" items are unchanged in kind and still need a human check (G-02).

**Needs review (axe "incomplete", not violations):** `color-contrast` could not be computed on 9 states because the text sits under or beside an overlapping layer: admin tabs at 375 (Event queue, Reports, Venues, Roles, Staff access log: the horizontally scrolling tab list), the facilitator picker and the Private: matching dialog and the *I was there* sheet (text over the sheet backdrop edge), and the rate-limited Discover banner at 375. Recommendation for `@frontend.eng` / `@ux.designer`: spot-check these by eye or with a contrast picker in the next ux-review pass; the token pairs involved already pass on plain surfaces.

**What this does not cover:** screen readers, keyboard-only walks beyond Discover and create-circle, focus order inside sheets, zoom to 200% / reflow at 320 px, and the states that are not rendered in mock (G-03). An axe pass is not a human accessibility judgment.

### 5.5 QA-001 re-verification (event codes independent of `SESSION_SECRET`)

`@backend.eng` replaced HMAC-with-`SESSION_SECRET` by a per-code salted scrypt hash (migration `0003`, `backend.md` §4 "Event-code hashing"). Re-verified on an isolated stack: database `peers_qa` created and migrated to `0003`, seeded with `SESSION_SECRET` = secret A; backend `uvicorn :8001` started with a **different** secret B (`ANTHROPIC_API_KEY` empty, own `DEMO_ACCESS_CODE`); `next dev -p 3200` in live mode. Stored row: `scrypt$16384$8$1$…`, 114 characters, active.

| # | Check (through `:3200/api`) | Expected | Result |
|---|-----------------------------|----------|--------|
| 1 | `test:live` #11: Grace enters `WRONG1`, then `CAFE42` in the *I was there* sheet | refused, then confirmed by code | passed |
| 2 | Ken `POST /events/{coffee}/checkin` `WRONG1` | 422 `code_invalid` | 422 `code_invalid` |
| 3 | Ken `CAFE42` (seed secret A, server secret B) | 200 confirmed, source code | 200 `confirmed`, `attendance_source: code` |
| 4 | Olivia (host) rotates the code on the secret-B server | new code returned once | 200, new code issued |
| 5 | Restart the backend with `SESSION_SECRET` **unset** (random per process); Nina enters the old `CAFE42` | 422 (rotated away) | 422 `code_invalid` |
| 6 | Same restarted server: Chris, Lily, Sam enter the rotated code | 200 confirmed by code | 200 ×3, `attendance_source: code` |

Backend unit coverage of the same: `test_events.py::test_qa001_seeded_code_works_under_any_session_secret` (different secret, and none) and `test_qa001_code_hash_is_salted_and_bound_to_the_event` (salt, event binding, legacy 64-char form and weakened cost parameters fail closed), both in the 93 passing. QA stack stopped and `peers_qa` dropped afterwards; the operator's :8000, :3000 and `peers` (at `0003`, read only for `alembic check`) were not stopped, rebuilt or reseeded.

## 6. Coverage

- **Backend statements: 96%** (pytest-cov run ephemerally through `uv run --with pytest-cov`; no dependency added to `pyproject.toml` or `uv.lock`). Lowest modules: `app/crews/runtime.py` 67% (lines 184–251 are the real CrewAI kickoff, which the tests replace by design; that path was exercised live in §5.2), `app/seed.py` 84% (the CLI entry), `app/ai/suggestions.py` 90% (assembly error branches), `app/services/events.py` 93%.
- **API operations: 75 / 75** have at least one 2xx test (route-coverage check in `conftest.py`).
- **Frontend: line coverage not measured** (no instrumentation). Functional coverage is by spec: 128 mock specs over 3 viewports, 33 visual baselines, 14 live specs.
- **ux.md acceptance IDs**: UX-001 to UX-023 each map to a spec in `frontend.md` §6, all passing in this run, except UX-008 (checked by review) and UX-016 (409 facilitator leave, code reading only; F-026).

## 7. Traceability

Status: **pass** = automated check passed in this run (or, for AC-015 / MP-003 / MP-007, in `evals.md`); **pending** = owned by a later gate; **partial** = a part is not covered, named in Notes.

| ID | Requirement (short) | Evidence (this run) | Status | Notes |
|----|---------------------|---------------------|--------|-------|
| AC-001 | Non-opted-in never appears | `test_privacy.py`; probe; `ui.spec` UX-005; journey | pass | |
| AC-002 | Reconnect list: confirmed and opted in only | `test_events.py`; journey (both runs); live #11 | pass | |
| AC-003 | Only the recipient accepts | `test_privacy.py`; journey; probe | pass | |
| AC-004 | Contacts need both grants; revoke hides | `test_privacy.py`; journey; live #7 | pass | |
| AC-005 | Block hides both ways; requests refused | `test_privacy.py`; probe | pass | |
| AC-006 | Unapproved event invisible everywhere; approval logged | `test_events.py` (17 endpoints); probe; journey; live #10, #12 | pass | |
| AC-007 | Suggestions eligible, grounded, no state change | `test_ai.py`; journey (stand-in and real call) | pass | Model quality: EC-003, EC-005 in `evals.md` |
| AC-008 | No faith in input or reasons without opt-in | `test_ai.py`, `test_guardrails.py`; 1 real sample | pass | Eval-gated by EC-006 |
| AC-009 | Model down or over budget → message + filter results | `test_ai.py` (timeout, refusal, schema, spend, breaker, no key); probe; live #5, #6; `states.spec` | pass | |
| AC-010 | Co-members / co-hosts / admin get no pair data | `test_privacy.py`; probe; journey | pass | |
| AC-011 | Approval-policy circle: member only after approval; leave at once | `test_circles_and_admin.py`; journey; live #9 | pass | |
| AC-012 | Unknown capacity reads "Unknown"; no booking | `test_ac012…`; `test_contract.py`; probe | partial | API null verified; the UI's `orUnknown` rendering is code-read, not asserted by a spec |
| AC-013 | Follow-up counted once; "no report" ≠ "no catch-up" | `test_privacy.py`; journey | pass | |
| AC-014 | Scripted MP-004 journey on seed | `test_e2e_journey.py`; proxy journey 21/21 | pass | New in this epic |
| AC-015 | AI eval meets thresholds | `evals.md` §6.1 (EC-001 to EC-016, Sonnet 5.5) | pass | Moved from pending, operator-approved doc sync 2026-11-22. Still pass after the EV-001 to EV-003 fixes: targeted re-run `evals.md` §6.8 (EC-001 0.873) |
| AC-016 | Onboarding ≤ 4 screens, skippable, consent off | `test_session_and_profile.py`; `ui.spec` UX-001; live #3 | pass | |
| AC-017 | Draft saves nothing until accepted; raw text deleted | `test_ai.py` (stand-in); live #5 fallback branch | pass | Live draft branch not run here (integration ran it once) |
| AC-018 | No faith or sensitive tag from free text | `test_ai.py`, `test_guardrails.py` | pass | Eval-gated by MP-007 / EC-006 |
| AC-019 | Matching-only absent for others; prompt has MD-021 fields only | `test_privacy.py`, `test_ai.py`; probe; `ui.spec` UX-005 | pass | Paraphrase leakage: EC-007 |
| AC-020 | Staff scope and view log | `test_ac020…`, `test_cr016…`; probe | pass | |
| AC-021 | Claim → no list until approved; decline reveals nothing | `test_events.py`; `ui.spec` UX-013 | pass | Declined-claim UI not rendered (ux-review §1) |
| AC-022 | Code within 7 days; wrong / expired / disabled; 6th refused | `test_events.py`; probe; live #11 | pass | |
| AC-023 | Past-dated event goes through the queue | `test_events.py` | pass | Past-date banner UI not rendered |
| MP-001 | Privacy and access tests pass | AC-001 to AC-006, AC-010, MN rows below | pass | |
| MP-002 | Admin gate works and leaves a record | AC-006 rows; journey step 2 | pass | |
| MP-003 | AI suggestion eval | `evals.md` §6.1 (EC-001, EC-003, EC-005 to EC-011, EC-013) | pass | Moved from pending, 2026-11-22 |
| MP-004 | End-to-end journey | AC-014 | pass | |
| MP-005 | Funnel metrics match hand counts | `test_mp005…`; journey (+1 first catch-up) | pass | |
| MP-006 | No demand claim; data labelled synthetic | demo marker on every screen (ux-review M-008, visual baselines); metrics labelled synthetic (probe) | pass | |
| MP-007 | Profile assistant eval | `evals.md` §6.1 (EC-002, EC-004, EC-006, EC-012, EC-014) | pass | Moved from pending, 2026-11-22. EC-004 is verbatim traceability (evals OQ-E03) |
| MN-001 | No automatic directory entry | `test_session_and_profile.py`; journey (consent unchanged after reconnect) | pass | |
| MN-002 | No contacts via request or acceptance | `test_privacy.py`; probe; journey | pass | |
| MN-003 | AI has no write path | `test_ai.py` (row counts); journey; CR-008 zero tools | pass | |
| MN-004 | No faith inference; faith only with opt-in | `test_ai.py` (prompt contents), faith-circle tests | pass | Eval-gated |
| MN-005 | No unapproved event visible | AC-006 | pass | |
| MN-006 | Association gives no pair access | AC-010 | pass | |
| MN-007 | Registration ≠ attendance ≠ membership | `test_events.py`; journey (registered Tom refused; attendee not made member) | pass | |
| MN-008 | No real users or outreach | seed labelled synthetic; no mail/SMS/messaging code (grep of `backend/app`) | pass | Static check only |
| MN-009 | No booking or payments | `test_contract.py` | pass | |
| MN-010 | No invented venues | `test_ac012…`; probe (all `synthetic`) | pass | |
| MN-011 | Server-side authZ; forged actor rejected | `test_session_and_profile.py`; probe | pass | |
| MN-012 | No sensitive fields; coarse area | `test_session_and_profile.py` (MD-001, MN-012) | pass | |
| MN-013 | Assistant never saves by itself | `test_ai.py` AC-017 | pass | |
| MN-014 | Assistant infers no faith or sensitive tag | `test_guardrails.py`, `test_ai.py` | pass | Eval-gated (MP-007) |
| MN-015 | Raw text private, never to suggestion model, deleted | `test_ai.py` (discard, sign-out, AC-019 test) | pass | |
| MN-016 | Onboarding never gates consent | `test_session_and_profile.py` | pass | |
| MN-017 | Claims and codes never bypass the gate | `test_events.py`; probe (locked-out user gets no list) | pass | |
| EC-015 | Graceful fallback under fault injection | `test_ai.py`; probe; `states.spec` | pass | Reported again in `evals.md` |
| EC-016 | Authorization suite | MN-011, AC-003, AC-006, AC-020 rows | pass | |
| UX-001–UX-023 | ux.md acceptance | `frontend.md` §6 specs; this run's `test:ui` and `test:visual` | pass | UX-008 by review; UX-016 code reading only |

**Accessibility and responsive** (from this run plus `ux-review.md`): role-based locators, keyboard-only Discover and create-circle paths, focus ring, token contrast and target sizes, no overflow at 375, all three viewports in every mock spec. **Automated scan (2026-11-22): passed, 0 violations after the QA-004 fix** (axe WCAG 2.0/2.1 A/AA over 48 states × 3 viewports; 9 states need a human contrast check, §5.4). **Not tested**: screen readers, keyboard on other screens, 200% zoom / reflow, Safari and Firefox. A green visual run is not a human judgment pass; the baselines were accepted by the operator (ux-review §3b).

## 8. Known gaps (scoped, not blocking the demo)

| ID | Gap | Why acceptable for the demo | Owner |
|----|-----|-----------------------------|-------|
| G-01 | AI quality (MP-003, MP-007, EC-001 to EC-014) not measured here | **Closed 2026-11-22**: measured in `evals.md`, all gated criteria pass | `@qa.eng` `*run-evals` |
| G-02 | No screen reader pass; keyboard checked on two flows only; 200% zoom not checked; 9 axe "needs review" contrast items (§5.4). The automated axe scan is now covered (§5.4) | Axe finds no violation after the QA-004 fix | `@frontend.eng` / `@ux.designer` |
| G-03 | UI states not rendered: wrong / expired / locked code messages beyond "didn't work", declined claim, event draft validation and past-date banner, venue editing, follow-up form, block and report sheets, revoke dialog, UX-016 409 toast | API behaviour behind each is tested; UI is low-risk reuse of shared components | `@frontend.eng` |
| G-04 | Safari and Firefox not run; live runs at 1280 only | Mock suite covers all viewports; transport is browser-independent | `@devops.eng` pre-demo check |
| G-05 | Real model path sampled once (1 suggestion); live assistant draft not run in this epic | **Closed 2026-11-22**: `evals.md` ran both crews (40 suggestions, 32 drafts on Sonnet) | `@qa.eng` `*run-evals` |
| G-06 | CI runs no Playwright suite | Local runs green; CI job is Deliver scope | `@devops.eng` `*configure-cicd` |
| G-07 | p95 latency not measured (one sample 4.8 s) | **Closed 2026-11-22**: `evals.md` EC-011 p95 11.5 s, EC-012 p95 3.8 s | `@qa.eng` `*run-evals` |
| G-08 | Deployed environment not tested (none exists yet); SAD §9 asks the smoke journey against the deployed preview | Must be re-run on the deployed demo | `@devops.eng`, then `@qa.eng` re-run of `test:live` and the journey |

## 9. Defects

| ID | Severity | Finding | Repro | Owner | Status |
|----|----------|---------|-------|-------|--------|
| QA-001 | Medium (was demo-day risk) | **Seeded event codes depend on `SESSION_SECRET`.** `hash_event_code` signs with the session secret (`backend/app/security.py` `_sign`). If the seed runs with a different secret than the server, or `SESSION_SECRET` is unset (a random secret per process, backend.md Assumptions), the seed code `CAFE42` is refused with "That code didn't work…", and every code issued before a restart or secret rotation stops working. The *I was there* demo step then fails | Seed `peers_qa` with secret A; start the backend with secret B; enter `CAFE42` on Founders' Coffee Morning → 422. Reseeding with secret B → accepted (live #11 passed) | `@devops.eng` (runbook: set `SESSION_SECRET` once, run the seed with the same env, never rotate during the demo window; reseed or have the host rotate the code after any rotation). Optional `@backend.eng`: hash codes with a separate key, or say so in `.env.example` | **resolved 2026-11-22.** Fixed by `@backend.eng` (salted scrypt, no process secret, migration `0003`). Re-verified: seed secret A / server secret B, `CAFE42` accepted in `test:live` #11 and by API; a rotated code still works after a restart with `SESSION_SECRET` unset; wrong and rotated-away codes refused (§5.5). Runbook note for `@devops.eng`: after migrating an existing database to `0003`, old codes are switched off, so reseed or have hosts rotate |
| QA-002 | Low | Admin sees *Join circle* / *Ask to join* on circle **cards** for circles they manage (the circle page is fixed, H-011) | Sign in as Ada → Circles | operator | **closed 2026-11-22.** Operator decision 2026-11-21: circle cards stay as they are for the admin (recorded in ux.md §2 and §5, 2026-11-22). Not a defect |
| QA-003 | Low | Spec drift, not a code defect: SAD §2/§4 still say "reason ≤ 25 words"; the guardrail drops only > 35 (operator decision OQ-B01). PRD does not yet say facilitators are members (OQ-04) | — | `@system.arch`, `@product-mgr`, `@ux.designer` | **resolved 2026-11-22.** Confirmed in the working tree (uncommitted): SAD Model and Context Strategy, Production Shape and §2 `SuggestionResult` now say prompt target about 25 words, dropped over 35, never truncated (OQ-B01), and §4 records facilitators as members; PRD v1.2 §2 and OQ-04 say facilitators are members and only the admin creates circles; ux.md §6 reason length aligned (OQ-UX06 struck) and the H-011 admin line recorded. Each file carries a 2026-11-22 Audit entry |
| QA-004 | **Serious** (WCAG 1.4.3, axe `color-contrast`) | On Discover, while Suggest is running, "Earlier results" are rendered inside `opacity-80` (`frontend/app/(app)/discover/discover.tsx` line 253), so muted card text drops to 3.91:1 and success text to 4.10:1 (needs 4.5:1). 38 nodes, all three viewports. The cards stay interactive, so this is not an inactive-component exception | Sign in as Mei → `/discover?mock_ai=slow` → Suggest people → wait 5 s → `npm run test:a11y` reports it on `discover-slow` (annotated as known) | `@frontend.eng` (suggested fix: drop the opacity, or dim with a non-contrast cue such as the existing "Earlier results" heading; then remove the `KNOWN` entry in `tests/a11y.spec.ts`; re-check visual baselines are unaffected, since no baseline covers the slow state) | **fixed 2026-11-22.** `@frontend.eng` removed the opacity; earlier results keep full contrast and a dashed frame marks them (`discover.tsx`). `KNOWN` in `tests/a11y.spec.ts` is empty. Re-verified: `npm run test:a11y` 144 passed, 0 violations on every state including `discover-slow` at all three viewports |

| QA-005 | High (pre-existing) | *Block* and *Report* on every person card closed as soon as they opened. The server rules were tested; the UI path never was (G-03) | Any card → ⋮ → Block | frontend.eng | **Fixed** 2026-11-29, tested at three widths |
| QA-006 | Low | Browser Back with unsaved note text loses it without asking; Back then Forward gives an empty box. Links, Sign out and closing the tab do ask (UX-046) | Type a note, press Back | ux.designer | Open; re-checked 2026-12-01, unchanged |
| QA-007 | **Medium** | *Not now* (and *Next*) onto a card with a link makes the production build prefetch that link: `GET /circles/{id}?_rsc=…`, `/events/{id}`, `/connections/{id}` on the frontend host, with the session cookie. The request names the card now shown, is the same for *Next*, and never reaches `/api`, so MN-024 holds. "No request is sent" (AC-042) and the network check of UX-056 do not. Development does not prefetch, so no mock test can see it, and the live test counted `/api` calls only | Production build, Mei, press *Not now* through every card with the network log open: up to 11 requests | frontend.eng: `prefetch={false}` on the links of `intro-card.tsx` and `card-actions.tsx`. Tried on a scratch copy: 0 requests | **Fixed** in `bd9aff8` (prefetch on hover, focus or touch only); re-verified 2026-12-01, §12.1 |
| QA-008 | Low | Press *Ask to connect*, then *Next* before the answer: a failure is shown nowhere, also not after *Previous*. The list keeps its card, so it always said so. While the answer is pending, *Previous* shows an active *Ask to connect* again; a second press is harmless (the server de-duplicates) | Mock: fail `POST /requests`, ask, Next | frontend.eng | Open. `discover-one.spec.ts`, `test.fail` |
| QA-009 | Low | After an action the card keeps its own state for the rest of the visit and hides a newer one from the server. Felix accepts, Mei changes a filter (a fresh `GET /discover` says connected): the card still says *Requested*, and *Withdraw* answers "We couldn't find that." Before this slice the list took the new state | As described, both views | frontend.eng | Open. `discover-one.spec.ts`, `test.fail` |
| QA-010 | Low | A blocked person is back in the cards and rows after leaving Discover and returning, until the list reloads, or for as long as it fails to (the cards stay beside the error banner). The server still refuses every request between them | Block, leave and return with `GET /discover` slow or failing | frontend.eng | Open. `discover-one.spec.ts`, `test.fail` |
| QA-011 | **Medium** | After a full load of Discover (typed address, reload or return visit), WebKit asks the frontend host again for a person's picture when their card appears, so *Not now* and *Next* send `GET /avatars/NN.webp`. It reached the server as a conditional request, as `/avatars` is served with `max-age=0`. It names the card now shown (pictures are distinct in the seed), not *Not now*, and reaches no `/api`, so MN-024 holds. Not seen after signing in without a reload, nor in Chromium or Firefox. Same criterion as QA-007, in one engine | WebKit 2388, production build: sign in as Mei, reload, press *Not now* through every card: 6 requests, also counted at a logging proxy | frontend.eng: a `Cache-Control` with a lifetime on `/avatars/:path*` in `next.config.ts`. `max-age=86400` tried on a scratch copy: 0 requests. Check that Vercel sends it | **Fixed** in `5d83cb1`; re-verified 2026-12-01, §12.2 |
| QA-012 | **Medium** | UX-060: at phone width, keyboard focus on a card's own button or link (*Ask to connect*) can stop partly under the fixed Suggest bar. *Next*, *Not now* and *Previous* keep clear (`CLEAR_OF_BARS`); the card's links and buttons and the end card's do not. Depends on text length, font and height, so the suite's one path on a Mac did not meet it; other cards do, with the Mac font too (§12.3). Missed by QA; found by CI (run 46625029530, Linux font) | Phone width with a wide font (Verdana), Discover, Tab to *Ask to connect* | frontend.eng: the same scroll margin on the card's actions, title link, menu and the end card | **Fixed** in `0a14d14`; re-verified 2026-12-01, §12.3. `discover-one.spec.ts` UX-060 (wide font) |
| QA-013 | Low | UX-061: at 320 px with a wide font, *Previous / Not now / Next* do not wrap and *Next* runs 2 px past the edge, so the page scrolls sideways. With the Mac font nothing overflows, but *Not now* breaks onto two lines. Found by CI (same run) | 320 px, Verdana, Discover | frontend.eng: let the row wrap | **Fixed** in `0a14d14`; re-verified 2026-12-01, §12.3. `discover-one.spec.ts` UX-061 (wide font) |
| QA-014 | Low | Phone filter sheet: undoing the last chosen interest or challenge collapses *More* while the person is in it, and focus drops to the page (Chromium, Firefox). The disclosure's `open` follows the count. The old tablet and laptop layout had the same rule; §13 moved it into the phone sheet | Phone, Filters, More, pick one interest, pick it again | frontend.eng: open *More* by default only when the sheet opens, not on every change | **Fixed** 2026-12-03 (PR #8); re-verified, `filters.spec.ts` fails with the fix undone |
| QA-015 | Low (pre-existing) | Keyboard *Clear all filters* removes the button that has focus, so focus drops to the page; the old panel did the same | Tablet or laptop, a filter on, Tab to Clear all, Enter | frontend.eng: move focus to the bar or the first chip | **Fixed** 2026-12-03 (PR #8); re-verified, `filters.spec.ts` fails with the fix undone |
| QA-016 | Low (pre-existing) | Phone sheet footer "Show 7 results" counts people and circles; One at a time then says "1 of 8", events included. Same text as before §13 | Phone, Filters, Seasoned entrepreneur | ux.designer: wording ("Show 7 people and circles") | Open |

No open defects above Low. QA-004 is fixed and re-verified. Integration defects D-1 to D-3 were re-checked and stay fixed (per-visitor wrong-code limit tested; reseed keeps traces, `seed --reset` printed "model-call log kept"; 500 message aligned).

## 10. Future work (non-MVP tests)

- Accessibility: VoiceOver and NVDA passes; keyboard walk of every screen; 200% zoom and 320 px reflow; extend the axe scan to the states in G-03 once they render, and to the live suite.
- Cross-browser: WebKit and Firefox projects in Playwright; Safari with `COOKIE_SECURE=false` locally.
- Live suite at phone and tablet widths; a UI-level MP-004 journey spec (the API journey exists).
- Load and latency: p95 for non-AI endpoints (SAD target 500 ms) and for suggestions at the 50-candidate cap.
- Concurrency: two replicas (in-memory drafts and circuit breaker are per process, backend.md §9).
- Session expiry mid-use (12 h TTL) redirect behaviour; restart during an unsaved draft.
- Security-oriented tests for `@security.eng`: `X-Forwarded-For` spoofing against the demo-code limit (accepted D-1 trade-off), admin self-approval (accepted risk), CSRF posture of `SameSite=Lax` cookie writes.
- Real-user pilot gates (PRD P2): consent wording, retention and deletion, report handling (OQ-10), request expiry (OQ-06).
- Frontend line coverage instrumentation.

## 11. PRD v1.3 slice 1 and the catch-up log (2026-11-30)

| Suite | Result |
|-------|--------|
| Backend ruff, format, mypy | clean, 54 files typed |
| Backend pytest | **417 passed**, route coverage passed; 97% of statements; journal, crypto, catch-ups, prep, reflection and export modules 100%, `services/connections.py` 96% |
| Migration `0005` | up, down, up on a scratch database with six kinds of old row; no drift |
| `test:ui` | **370 passed**, 11 skipped (rail and keyboard tests run at 1280 only) |
| `test:a11y` | **189 passed** (63 states × 3 widths), 0 serious or critical |
| `test:visual` | **33 passed** after three operator-approved `connections-*` updates |
| `test:live` | **19 passed** twice, production build and CSP |
| Deliberate faults | 34 (15 journal UI, 8 catch-up UI, 11 catch-up API), all caught by the end; two needed a test added or tightened. The backend journal's own 17 are in `backend.md` §10 |

Plain `npm run lint` fails on this machine because of the untracked `frontend/.next-prototype/`; a clean checkout passes. Suites ran on the code of `2f618f9` and `1e7aad3`; only tests, documents and baselines changed after. Not run again on the final commit: `test:ui`, `test:a11y`.

| Criterion | Evidence | Result |
|-----------|----------|--------|
| AC-013 | `test_catch_ups.py` same-date and funnel tests | pass |
| AC-024 | `test_journal_access.py` (every journal route, every role, pair-mate, forged); live #17 | pass |
| AC-025 | `test_journal_isolation.py` with and without notes | pass |
| AC-026 | `test_connection_end.py`; live #19 | pass |
| AC-027 | `test_journal_access.py`, `test_connection_end.py`; UX-041. The AI prep part is slice 4 | pass for slice 1 |
| AC-028 | `test_prep_reflection_export.py`; UX-043; live #17 | pass |
| AC-043 | `test_catch_ups.py` (17 responses byte-for-byte equal); UX-050; live #18 | pass |
| UX-033 to UX-052 | `journal.spec.ts`, `catch-ups.spec.ts` | pass |

### Verification checklist

| Check | Result | AC-* | Note |
|-------|--------|------|------|
| Correctness — unit | pass | AC-013, 024 to 028, 043 | 417 backend tests |
| Correctness — integration / smoke | pass | AC-024, 026, 028, 043 | 19 live tests; `ux-review.md` for the UI |
| Security — no new secrets; tools stay on the SAD allowlist | pass | – | No tool, agent or prompt changed: `backend/app/ai` and `app/crews` are identical to `main`. `evals.md` stays valid. `JOURNAL_KEYS` is the only new secret name |
| Maintainability — change stays inside MVP and the recorded pattern | pass | – | One dependency (`cryptography`), decided in the SAD; no model call added |
| Author explanation — what shipped and why it is safe to release | pass | – | People can keep encrypted notes and open items about a connection, log catch-ups, open a template prep card, see a reflection, export, and end a connection. Only the author's rows are ever read for them; ending deletes the remover's text in one transaction. Safe to release once backend and frontend go together and `JOURNAL_KEYS` is set first; after `0004` and `0005` the way back is a fix forward |

**Not tested**: screen readers, Safari and Firefox, the phone's native date picker, 200% zoom, key rotation on a real host, 200 notes of 4,000 characters on one page.

## 12. PRD v1.3 slice 2: Discover "One at a time" and the avatar number (2026-12-01)

| Suite | Result |
|-------|--------|
| Backend ruff, format, mypy | clean, 54 files typed |
| Backend pytest | **432 passed** (425 before the 7 added here), route coverage passed, 97% of statements |
| Migration `0006` | A database migrated and seeded with the code of `main` at `0005`, then upgraded: 13 of 13 demo people set, constraint present, no drift; down and up again. The old backend seeds and runs on the new schema |
| `tsc`, ESLint | clean (the untracked `.next-prototype/` left out) |
| `test:ui` | **500 passed**, 13 skipped (472 and 11 before) |
| `test:a11y` | **228 passed** (76 states × 3 widths), 0 serious or critical |
| `test:visual` | **39 passed**; no baseline written |
| `test:live` | **21 passed** twice (20 before), production build and CSP, no model key; the 21st is QA-007, expected to fail |

`test:a11y` and `test:visual` ran on `8aed670`; only tests and documents changed after.

| Criterion | Own evidence, beyond the builder's tests | Result |
|-----------|------|--------|
| US-040 AC1, UX-053 | Switching leaves every store and the address unchanged (added) | pass |
| AC2, UX-054 | 4 order faults, all caught | pass |
| AC3, UX-058 | Fault on `aria-controls` caught | pass |
| AC4, AC-042 (events) | `GET /events?when=upcoming` had no test for ended, draft, queued, refused or cancelled events, or for order; added for a member, an organiser and the admin, plus the cards | pass |
| AC5, AC-042, MN-024, UX-056 | *Not now* through all cards on the production stack: a full database dump, cookies, local and session storage, IndexedDB, Cache API, `window.name` and the address are identical before and after; no `/api` call; a reload, leaving, and signing out from another screen forget it | **fail on one point: QA-007** |
| AC6, UX-057, UX-059 | – | pass; QA-008 and QA-010 are Low |
| AC7, UX-055 (AC-001, AC-005) | Every vocabulary value through the letter's sentences (added); blocking a suggested person (added); rows on the live stack hold no blocked, unlisted or admin person | pass; QA-010 Low |
| UX-060 | Focus and announcement faults caught | pass, with deviation 2 |
| UX-061 | Also 320 px with a 47-character name, 200-character summary and 120-character title (added) | pass |
| UX-062 | Diff of `cards.tsx` read against `main`: same markup and rules; actions and dialogs moved unchanged | pass |
| UX-063, US-034 AC3, AC4, MN-025 | The draw reproduces from `random.Random(20261130)`; `avatar` is declared on `PersonCard` only, in no request body; no upload route; the trace row and crew input have none; 0, -1 and 100 refused by the database (added) | pass |

**Deliberate faults.** Backend 10: the builder's tests caught 7; the constraint, the order of events and ended events needed the tests added here. Frontend 28: 3 cannot be seen on the dev server; 5 got past the builder's tests and are now caught (`window.name`, filter back to the first card, stored view, blocked suggested person, *See event*); 1 is still missed (the initials cover's pattern taken from the name instead of the id, which §9's own tests cover for events and circles).

**§12 deviations (`frontend.md` §14): all ten accepted.** 1, 3 and 10 follow from UX-055, §12.3 and UX-062. 2: §12.6 asks for the existing tab keys, so focus stays on the tab; UX-060's "each time" should read "each move". 5 is stricter than the spec. 4 is the list's behaviour today, but the filters still look on beside a suggested person they exclude; the line says "Suggested by AI". 6, 7 and 8 are sound. 9 is for the operator to know: the place in the cards survives leaving, *Not now* does not. **Not declared:** after a failed reload the cards stay under the banner, where §12.5 says the banner takes their place (part of QA-010).

**Evals: none needed.** `app/ai`, `app/crews`, `backend/evals` and the dependencies have no difference from `main`, and the prompt payloads for all 13 viewers are byte-identical on both (48,814 characters, same hash). `evals.md` stays valid. Model calls: 0.

### Verification checklist

| Check | Result | Note |
|-------|--------|------|
| Correctness — unit, integration | pass, except QA-007 | UI look: `ux-review.md`, accepted by the operator |
| Security | see `security.md` §7 | No new secret, tool, agent or dependency |
| Maintainability | pass | One set of card actions for both views |
| Author explanation | pass | Discover opens on one card at a time. Order and sentences are fixed rules in the browser; *Not now* is memory only; avatars are numbers with no meaning. Safe to release once QA-007 is settled; migration first |

**Not tested**: screen readers, Safari and Firefox, real touch devices, 200% zoom, the browser's back-forward cache after another site (it could keep *Not now* in memory), real model reasons in the letter.

### 12.1 Re-check of QA-007 (2026-12-01, code of `9e1f40d`)

| Check | Result |
|-------|--------|
| `test:live`, production build, scratch database, no model key | **28 passed** |
| `test:ui`, `test:a11y`, `test:visual` (`--update-snapshots=none`) | **500 passed**, 13 skipped; **228 passed**; **39 passed**. `tsc` and ESLint clean. No backend file changed, so pytest was not rerun |
| *Not now* through every card: mouse (Mei, Sam, Lily, Ravi), keyboard, touch, and mouse at phone width | 0 requests in Chromium, Firefox and WebKit (touch not in Firefox), starting from sign-in |
| Pointer still at six heights of the card, keyboard *Not now* | no link prefetch in any engine; WebKit requests pictures: QA-011 |
| Turn to one circle, then *Not now* through the rest; leave Discover and come back, then *Not now* | no further request |
| Hover prefetches, and the link opens | pass in all three |
| Deliberate faults | No touch, no focus, always prefetch, `mouseenter`, plain link in the person's actions: all caught. `IntroCard` keyed by kind: not caught and not visible, as Next.js here prefetches a route once, not once per circle |

AC-042 and UX-056: **pass in Chromium and Firefox; fail in WebKit on QA-011.** One probe run met "We couldn't load the app": a `read ECONNRESET` between the proxy and uvicorn on a reload, seen once, and *Try again* is offered. It is outside this change.

**Not tested**: real Safari and iPhones (Playwright's WebKit stands in), the deployed host's headers.

### 12.2 Re-check of QA-011 (2026-12-01, code of `5d83cb1`)

| Check | Result |
|-------|--------|
| *Not now* through every card after sign-in, a typed address, a reload (Mei, Sam, Ravi), a new tab, and a visit to the list; counted in the browser and at a logging proxy | 0 requests in Chromium, WebKit, WebKit as an iPhone, and Firefox (28 of 28) |
| `/avatars/01.webp` on the production build | `public, max-age=86400` with all five security headers; a missing picture is a 404 that is not stored; no other path has the lifetime |
| `test:live` with `LIVE_WEBKIT=1` | **30 passed** |
| `tsc`, ESLint (changed files) | clean |

AC-042, UX-056: **pass in all three engines**, so US-040 AC5 passes. `test:ui` (500 passed) is the builder's run on this code; `test:a11y` and `test:visual` passed on `9e1f40d` (§12.1) and nothing they see changed since.

**Not tested**: real Safari and iPhones, the deployed host, a page left open past the one-day lifetime (it could ask again). CI does not run WebKit, so only the header test guards this there.

### 12.3 QA-012 and QA-013: log and re-check (2026-12-01, code of `0a14d14`)

| Check | Result |
|-------|--------|
| Every Discover card and the end card, Tab and Shift+Tab over each control, plus sideways overflow: 320, 375 and 768 px, system font and Verdana, Chromium (Mei, Sam), WebKit and Firefox (Mei); mock API | old code: covered controls or overflow in all three engines (50 cases). Fixed code: **0** in 294 card views and 2,666 focus checks |
| `test:ui`, `test:a11y`, `test:visual` (`--update-snapshots=none`) | **504 passed**, 15 skipped; **228 passed**; **39 passed** |
| `test:live`, production build, scratch database, no model key, `LIVE_WEBKIT=1` | **30 passed** |

UX-060 and UX-061: **pass**. **Independence**: same session as the fix; the probe was written for this check and proven on the old code.

**Not tested**: the *Show* filter sheet and the rows under *See everyone* in this probe (UX-060's own test reaches some rows), 200% zoom, large system text, real phones. At 320 px the tab bar's labels *Discover* and *Connections* touch or overlap; seen in passing, outside this change, not logged as a defect.

### 12.4 Compact Discover filters, PR #8 (2026-12-02, code of `4bcfdda`)

| Check | Result |
|-------|--------|
| Diff | `discover.tsx` changes layout only: filter state, `changeFilters`, the request and the empty states are untouched. No backend, API or dependency change |
| Builder's runs on this code | `test:ui` 519 passed / 21 skipped, `test:a11y` 231 passed, `test:visual` 39 passed after the approved baseline update, `test:live` 29 passed / 1 skipped (`frontend.md` §15). Not rerun here |
| Probes in Chromium, WebKit and Firefox (mock API) | filters set and counted, *More filters* closes by its footer with focus back on the opener (WebKit gives it to the bar, as WebKit does not focus a clicked button), a filter change goes back to the first card |
| Phone sheet | QA-014; footer count QA-016 |
| Keyboard *Clear all* | QA-015 |
| 1280 with 200% text | the bar wraps to about 500 px; nothing overflows or is cut off |

| Criterion | Result |
|-----------|--------|
| UX-064 | **deviation**: about 110 px at 1280 and 150 px at 768 against 72 and 120, because *Show* stays in the bar (operator, 2026-12-02). The card's name is on the first screen at both |
| UX-065, UX-067, UX-068 | pass |
| UX-066 | pass, with the builder's note: the native modal sheet keeps focus off the page; Tab past its end goes to the browser |

**Not tested**: real phones and screen readers, 200% zoom on tablets, Safari itself.

## Sources

- `project-context/1.define/prd.md` (v1.2), `system-description.md` (AC-001 to AC-023, MN-*, MP-*), `user-stories/US-001` to `US-025`
- `project-context/1.define/sad.md` §8, §9 (EC table), Control Register CR-001 to CR-017
- `project-context/1.define/ux.md` (UX-001 to UX-023)
- `project-context/2.build/setup.md`, `backend.md`, `frontend.md`, `integration.md`, `ux-review.md`
- `backend/tests/*`, `frontend/tests/*` (incl. `a11y.spec.ts`), `frontend/tests-live/live.spec.ts`, `backend/app/security.py`, `backend/app/services/events.py`, `backend/migrations/versions/0003_event_code_salted_hash.py`, `backend/app/seed.py`, `frontend/app/(app)/admin/admin.tsx`, `frontend/app/(app)/discover/discover.tsx`, `frontend/app/tokens.css`
- `frontend/test-results/a11y/*.json` (per-screen axe output, regenerated on each run; not committed)
- `project-context/2.build/logs/model-traces.jsonl` (cost of the one call)
- `.claude/rules/aamad-core.md`, `delivery-workflow.md`, `adapter-crewai.md`, `aamad.config.yml`

## Assumptions

- The seed in `backend/app/seed.py` is the demo dataset; the journey uses Olivia, Ada, Felix, Dee, Ravi and Tom.
- Moving an event's dates into the past in the database is an acceptable stand-in for an event happening; every other step goes through the API.
- The isolated `peers_qa` stack is equivalent to the operator's stack (same code, same migrations, same seed); it used its own `DEMO_ACCESS_CODE` and `SESSION_SECRET` values, not the operator's.
- A test-only file added by QA (`backend/tests/test_e2e_journey.py`) is within the persona's `*test-integration` remit; no application code was changed.
- axe-core's automated rules catch a subset of WCAG 2.1 A/AA failures; a clean result on a screen means no detectable violation, not conformance.
- The `discover-slow` state is representative of every Suggest waiting state (slow, first second of a normal run), since all render the same dimmed grid.
- `aamad.config.yml` sets no `quality` or `security` keys, so the 1.0 defaults apply: evals and a security assessment are required before Deliver.

## Open Questions

- ~~**QA-004**: fix before Deliver or accept?~~ **Resolved 2026-11-22**: fixed by `@frontend.eng` and re-verified.
- ~~EV-001 to EV-003 (`evals.md`)~~ **Fixed and verified 2026-11-22**: backend suite 160 passed; targeted eval re-run passes (`evals.md` §6.8). EV-003's CR-007 verification also sits with `@security.eng`.
- Should `@devops.eng` add `npm run test:a11y` as its own CI job next to the visual-regression job (G-06)?
- The `test:ui` flake on the first run of 2026-11-22 (5 tablet failures in `create-circle.spec.ts`, 24.7 min) did not reproduce; if it recurs, `@frontend.eng` should look at dev-server compile time under load rather than the specs.
- Uncommitted QA files for the operator to commit or not: `backend/tests/test_e2e_journey.py`, `frontend/tests/a11y.spec.ts`, `frontend/package.json` / `package-lock.json` (`@axe-core/playwright` 4.14.0, `test:a11y` script), this `qa.md`.
- Re-run `npm run test:live` and the MP-004 journey against the deployed demo once `@devops.eng` has a preview (SAD §9 smoke on the deployed preview).

## Audit

- 2026-11-21T14:20Z–15:45Z — persona: `qa-eng` — action: `*qa` (with `*test-unit`, `*test-integration`, `*test-visual`, `*verify-flow`, `*log-defects`, `*future-work`) — output: `project-context/2.build/qa.md` — runtime resolved: `crewai` (env `AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml` `runtime.target`) — `project.mode`: greenfield.
- Files written: `project-context/2.build/qa.md` (temp file then rename); `backend/tests/test_e2e_journey.py` (new test, test-only). No application code, config, baseline or dependency changed. Nothing committed. No doc sync needed: no application source, runtime config, env example or deploy config changed.
- Coverage tool: `pytest-cov` run ephemerally with `uv run --with pytest-cov`; not added to `pyproject.toml` or `uv.lock`.
- Local stack: the operator's backend :8000, frontend :3000 and database `peers` were not stopped, reseeded or rebuilt. QA used `peers_qa` (created, seeded with `app.seed` / `app.seed --reset` three times, dropped at the end), backend :8001 and `next dev -p 3200`, all stopped afterwards. The operator's leftover "Live check circle …" in `peers` is untouched.
- Model calls: **1** (`suggest_v1`, `claude-sonnet-5-5`, `effort: low`, no temperature, `max_tokens` 3,000; 3,542 in / 378 out tokens; 4.8 s; **US$0.0126**). The trace went to `project-context/2.build/logs/model-traces.jsonl` and to `model_traces` in `peers_qa`, which was dropped, so the operator database's in-app spend counter does not include it. Cumulative logged spend across epics in the JSONL file: **about US$0.077** of the US$20 cap. Every other AI request in this epic was a fallback or a stand-in crew (US$0).
- Prompt Trace: not applicable; no prompt was authored or changed. The live call used the backend's `suggest_v1`; its trace holds ids, counts and a prompt hash only (CR-013).
- Visual baselines: none updated (`test:visual` 33 passed against the existing files).
- 2026-11-22T01:20Z–02:25Z — persona: `qa-eng` — action: QA follow-up (operator-approved 2026-11-22): `*test-integration` (QA-001 re-verify), `*qa` (accessibility scan, full re-run), `*log-defects` — output: `project-context/2.build/qa.md` — runtime resolved: `crewai` — `project.mode`: greenfield.
- Files written: `frontend/tests/a11y.spec.ts` (new, test-only); `frontend/package.json` (`@axe-core/playwright` 4.14.0 exact in devDependencies, operator-approved; new `test:a11y` script); `frontend/package-lock.json` (one added package; `axe-core` 4.14.0 was already locked); `project-context/2.build/qa.md` (temp file then rename). No application code, baseline, backend dependency or spec file changed. Nothing committed. `npm audit` reports 7 moderate advisories in the existing ESLint toolchain, none from the new package; not acted on.
- Local stack: QA used `peers_qa` (created, migrated to `0003`, seeded once with its own secret, dropped at the end), backend :8001 (secret B, then restarted with `SESSION_SECRET` unset) and `next dev -p 3200` in live mode, all stopped afterwards. The operator's backend :8000, frontend :3000 and database `peers` were not stopped, rebuilt or reseeded; `alembic check` read `peers` only. Mock Playwright runs used `PW_PORT=3150`.
- Model calls: **0** (`ANTHROPIC_API_KEY` empty for the QA backend; AI paths returned fallbacks). Spend: US$0.
- Prompt Trace: not applicable; no prompt was authored or changed.
- Spec files read to confirm QA-003: `project-context/1.define/prd.md`, `sad.md`, `ux.md` (working tree, uncommitted); not edited.
- 2026-11-22T15:03Z — persona: `qa-eng` — action: record operator decisions and the approved doc sync, with a QA-004 re-check (`*qa` accessibility re-run) — output: `project-context/2.build/qa.md` — runtime resolved: `crewai` — `project.mode`: greenfield.
  - Edits: verdict and Deliver-gate paragraph; §3 a11y row; §5.4 QA-004 re-check; §7 AC-015, MP-003 and MP-007 from pending to pass (evidence `evals.md` §6.1); §7 accessibility line; §8 G-01, G-05 and G-07 closed, G-02 updated; §9 QA-004 fixed; Open Questions (QA-004 resolved; EV-001 to EV-003 routing added).
  - Command: `PW_PORT=3150 npm run test:a11y` (mock API, `next dev` on :3150). Run 1: 138 passed and 6 failed on Playwright trace-file `ENOENT` at context close. Run 2, unchanged: 144 passed, 0 axe violations. The operator's :3000 app (still listening afterwards), :8000 backend and `peers` database were not stopped, rebuilt or touched.
  - Model calls: 0. Spend: US$0. No application code, test, baseline or dependency changed. Nothing committed. Written with a temp file then rename (Python step) and exact-string edits.
- 2026-11-22T16:10Z — persona: `qa-eng` — action: `*run-evals` follow-up (targeted re-run after commit 69f97dd) — output: `project-context/2.build/qa.md` — runtime resolved: `crewai` — `project.mode`: greenfield.
  - No verdict changed. AC-015, MP-003 and MP-007 stay **pass** on the re-run evidence (`evals.md` §6.8). Edits: Deliver-gate paragraph, AC-015 note, EV-001 to EV-003 open question marked fixed. Full backend suite re-run on an isolated database: 160 passed. Model spend for the re-run is recorded in `evals.md` (US$1.47). Nothing committed.
- 2026-11-28 — persona: `qa-eng` — action: live-suite fix for the deployed demo (operator-approved 2026-11-28) — output: `frontend/tests-live/live.spec.ts`, `frontend/playwright.live.config.ts`, this line — runtime resolved: `crewai`. Cookie check now compares the domain to the `LIVE_BASE_URL` hostname and requires `Secure` on https (`HttpOnly`, `SameSite=Lax` kept). Against a non-localhost `LIVE_BASE_URL` the suite is read-only by default (11 writing or model-calling tests skipped; `LIVE_ALLOW_WRITES=1` overrides, `LIVE_READONLY=1` forces it locally); added read-only Discover-filter and Events-listing tests; the create-circle name is now `Live check circle (test, ignore) …` (no delete endpoint). Verified `LIVE_READONLY=1 LIVE_BASE_URL=http://localhost:3000 npm run test:live` against the operator stack: 5 passed, 11 skipped; no database writes (wrong-code counter is in memory). Writing tests not re-run (guards only). Model calls: 0. Nothing committed.
- 2026-11-28 — main session — CI `live-smoke`: the register test had lost its sign-in in the read-only split (fixed, 8c9654b); then "circles: ask to join" failed once on CI after passing on the previous run (timing on a slow runner). Live config now retries once in CI and waits 10 s per expectation. Known flaky; re-check after the demo.
- 2026-11-30 — persona: `qa-eng` — actions: `*qa`, `*test-unit`, `*test-integration`, `*test-visual`, `*verify-change`, `*log-defects` (PRD v1.3 slice 1, catch-up log). Run in the main session as the persona, right after building the change, so it is not an independent check; model: claude-opus-5-5; runtime resolved: `crewai`. No model calls.
- 2026-12-01 — persona: `qa-eng` — actions: `*qa`, `*test-unit`, `*test-integration`, `*test-visual`, `*verify-flow`, `*verify-change`, `*log-defects` (PRD v1.3 slice 2). Run in a new session as the persona; it read the builder's code and records and did not write them. Files: this one, `backend/tests/test_discover_slice2.py` (new), `frontend/tests/discover-one.spec.ts`, `frontend/tests-live/live.spec.ts`. No application code, baseline or dependency changed. Databases `peers_qa2` and `qa2_test` created and dropped; `peers` not migrated or reset (still `0004`). Servers on 3150, 3160, 3201 and 8001, all stopped. Model: claude-opus-5-5; runtime resolved: `crewai`; model calls: 0. Prompt Trace: not applicable.
  - Incidents. (1) The computer slept during one run of `discover-one.spec.ts`; it was repeated twice, 130 passed each time. (2) `pkill -f "next-server" -n` was mistyped for macOS and at 00:14 also ended other processes of the operator whose command line holds "-n", Docker Desktop among them, so Postgres stopped without a clean shutdown. Docker and the same container were started again; recovery replayed nothing, and `peers` was then read in full (13 users, `0004`). Results counted above are from before or after, not across it.
- 2026-12-01 — persona: `qa-eng` — actions: `*verify-change`, `*log-defects` (QA-007 re-check) — this file only; no code, test or baseline changed. Run in the session of the first pass, not the builder's. Firefox and WebKit came from Playwright into the scratchpad. Database `peers_qa3` created and dropped; `peers` untouched (`0004`, 13 users). Servers on 3201, 3202 and 8001, stopped by process id. Model: claude-opus-5-5; runtime resolved: `crewai`; model calls: 0. Prompt Trace: not applicable.
- 2026-12-01 — persona: `qa-eng` — actions: `*verify-change`, `*log-defects` (QA-011 re-check) — this file only. Same session as the QA-007 re-check, not the builder's. Database `peers_qa3` created and dropped; `peers` untouched (`0004`, 13 users). Servers stopped by process id. Model: claude-opus-5-5; runtime resolved: `crewai`; model calls: 0. Prompt Trace: not applicable.
- 2026-12-01 — persona: `qa-eng` — actions: `*log-defects`, `*verify-change` (QA-012, QA-013) — this file only. Run in the builder's session, so not independent. Scratch database created and dropped; `peers` untouched. Model: claude-opus-5-5; runtime resolved: `crewai`; model calls: 0. Prompt Trace: not applicable.
- 2026-12-02 — persona: `qa-eng` — actions: `*qa`, `*verify-change`, `*log-defects` (PR #8, compact filters) — this file only. Run in the builder's session, so not independent. Probes on a dev server, mock API; no database used. Model: claude-opus-5-5; runtime resolved: `crewai`; model calls: 0. Prompt Trace: not applicable.
- 2026-12-03 — persona: `qa-eng` — QA-014 and QA-015 marked fixed after the builder's fault-checked tests and full `test:ui`, `test:a11y`, `test:visual` runs. Same session as the fix, not independent. Model calls: 0.
