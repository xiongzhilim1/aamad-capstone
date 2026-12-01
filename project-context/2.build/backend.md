# Backend — Peers & Circles (capstone MVP)

Backend built by `@backend.eng` (`*develop-be`, `*define-runtime`, `*implement-endpoint`, `*stub-nonmvp`, `*document-backend`, `*draw-diagram`). It implements SAD §2, §4 and the Control Register for PRD v1.2. The API contract was written first and is the file the frontend mocks against.

## 1. What was built

| Area | Status | Where |
|------|--------|-------|
| API contract: Pydantic schemas + OpenAPI | Done. 72 paths, 88 operations (2026-11-29) | `backend/app/api/schemas/`, `backend/openapi.json` |
| Data model and migration | Done. 28 tables, RLS enabled with no policies on all of them | `backend/app/db/models.py`, `backend/migrations/versions/` (`0001` to `0006`) |
| Policy module (all authorization and visibility rules) | Done | `backend/app/services/policy.py` |
| Non-AI endpoints (Must US-001 to US-015, US-023; Should US-016 to US-022, US-025) | Done | `backend/app/api/routes/`, `backend/app/services/` |
| Two crews with guardrails, traces and fallbacks | Done; verified live on Sonnet 5.5 | `backend/app/crews/`, `backend/app/ai/` |
| Rate limit, spend breaker, circuit breaker | Done | `backend/app/ai/controls.py` |
| Synthetic seed data and persona login | Done. 13 personas | `backend/app/seed.py` |
| PRD v1.3 slice 1: end a connection, journal, prep card, reflection, export (US-026 to US-030) | Done on branch `slice-1-journal`; see §10. No model is used | `backend/app/crypto.py`, `backend/app/services/{journal,prep_card,reflection,journal_export,connections}.py`, `backend/app/api/routes/journal.py` |
| Tests | 425 passing against Postgres (2026-11-30); none calls a model | `backend/tests/` |

## 2. API contract

- **Source of truth**: the Pydantic models in `backend/app/api/schemas/`. `backend/openapi.json` is exported from them with `uv run python scripts/export_openapi.py`. A test fails when the committed file is stale, so the frontend can generate types from the file.
- **Operation ids** are the handler names (`send_request`, `get_reconnect_list`), so a generated client gets readable method names.
- **Paths have no `/api` prefix.** The Next.js rewrite strips `/api` before proxying (setup.md §1).
- **Auth**: `POST /session/demo-access` (the demo access code), then `POST /session/persona`. The server sets an `HttpOnly`, `Secure`, `SameSite=Lax` cookie named `pc_session`. The actor is read from that cookie on every request. Request bodies reject unknown keys, so an `actor_id` in a body is a 422, and one in a query or header is ignored (MN-011, CR-011).
- **Error envelope** (SAD §4): `{"error": {code, message, fallback, trace_id}}` on every non-2xx response. Two optional keys were added: `fields` (on `validation_error`, so the UI can name the failing field as ux.md requires) and `retry_at` (on `rate_limited`).
- **Not found versus forbidden**: a resource whose existence is private returns 404 (unpublished events on every event endpoint, other people's requests and connections, a blocked or unlisted person). 403 is used when the resource is visible but the action is not allowed.
- **AI endpoints always return HTTP 200** with a `status` discriminator, so the frontend handles degradation in one place:
  - `POST /suggestions` → `status: "ok"` with `items`, or `status: "fallback"` with `fallback {code, message, retry_at}` and `filter_results` (MC-005, AC-009).
  - `POST /me/profile/draft` → `status: "draft"` with `draft`, or `status: "fallback"` (manual pickers, MC-006). `source_text` echoes the author's text so the form keeps it.
  - Fallback codes: `ai_unavailable`, `ai_timeout`, `ai_budget_exhausted`, `rate_limited`, `no_candidates`.
- **No streaming** (SAD §1).

### Endpoints added to the SAD §4 indicative table

The SAD table is marked indicative. These were needed by a user story or by ux.md and are in the contract:

| Endpoint | Why |
|----------|-----|
| `POST /session/demo-access`, `GET /session`, `GET /session/personas` | Demo access code before the persona picker (SAD §8, ux.md entry point) |
| `GET /vocabulary` | The fixed tag lists for the pickers (SAD §4 Validation) |
| `PUT /me/directory-consent` | Directory consent needs its own writer, because saving a profile must never change consent (US-002 AC5, MN-001) |
| `GET /me/profile/draft` | Reload keeps an unsaved draft |
| `GET /requests`, `GET /connections`, `GET /connections/{id}`, `GET /blocks`, `DELETE /blocks/{user_id}` | Connections queue and unblock (US-008, US-010) |
| `POST`, `PUT`, `DELETE /connections/{id}/catch-ups[/{catch_up_id}]` | Catch-up log (US-021, §11); replaced `PUT …/follow-ups/{number}` on 2026-11-30 |
| `POST /circles`, `GET /circles/{id}`, `PATCH /circles/{id}`, `GET /circles/{id}/applications`, `POST …/applications/{uid}/decline` | Circle page and facilitator tools (US-011, US-016) |
| `GET /events`, `GET /events/mine`, `GET /events/{id}`, `PUT /events/{id}`, `POST …/withdraw`, `POST …/cancel`, `PUT|DELETE …/co-hosts/{uid}`, `DELETE …/registrations/me`, `GET …/attendance`, `DELETE …/attendance-claims/me`, `GET /venues` | Event pages, host tools, co-hosts (US-012 to US-015, US-018, US-020, US-025) |
| `GET /admin/users`, `PUT /admin/users/{id}/roles` | The admin *Roles* screen (ux.md §2) |

## 3. Structure

```
backend/
├── app/
│   ├── main.py              app factory; startup crew check (CR-008); error handlers
│   ├── settings.py          env-based config
│   ├── security.py          signed session cookie; event-code hashing
│   ├── crypto.py            journal encryption; the only reader of JOURNAL_KEYS (CR-019)
│   ├── seed.py              synthetic seed (python -m app.seed [--reset [--wipe-traces]]; --reset keeps model_traces)
│   ├── domain/vocab.py      closed tag lists and enumerated states
│   ├── api/
│   │   ├── schemas/         the contract (request and response models)
│   │   ├── routes/          thin handlers, one module per area
│   │   ├── deps.py          session → Actor; admin gate
│   │   └── errors.py        ApiError and the error envelope
│   ├── db/                  SQLAlchemy models; one transaction per request
│   ├── services/
│   │   ├── policy.py        every visibility, consent and role rule
│   │   ├── journal.py       the only module that touches journal rows (CR-018, CR-020)
│   │   ├── prep_card, reflection, journal_export   built from the author's own rows
│   │   └── people, discovery, connections, circles, events, admin
│   ├── ai/
│   │   ├── suggestions.py   suggest(db, actor, trace_id): W06 → W07 → W08
│   │   ├── profile_assistant.py  draft / accept / discard: W21 → W22 → W23
│   │   ├── guardrails.py    W08 and W22 as pure functions
│   │   ├── controls.py      rate limit, spend breaker, circuit breaker, trace writer
│   │   └── schemas.py       model-facing output schemas (output_pydantic)
│   └── crews/
│       ├── config/agents.yaml, tasks.yaml
│       └── runtime.py       the only module that imports CrewAI
├── migrations/              Alembic
├── scripts/export_openapi.py
├── openapi.json             the exported contract
└── tests/
```

The API routes never import CrewAI (SAD §4 Runtime Integration Layer). `app/ai/*` calls one function, `runtime.run_crew`, which the tests replace with a stand-in.

## 4. Data model

![Core data model: consent, connections, circles, events](../diagrams/backend-eng/data-model.svg)

The editable source of this figure is `project-context/diagrams/backend-eng/data-model.html`. It shows the eleven core entities; the note on the figure lists the tables it leaves out.

- All 28 tables are in `backend/app/db/models.py`. `alembic upgrade head` creates them and enables Row Level Security with no policies on each (SAD §4, §8). `alembic check` reports no drift.
- `discovery_consents`: a row is a consent. `event_id` null is the directory consent; a non-null `event_id` is the per-event reconnection consent. Two partial unique indexes keep each unique.
- `profile_fields`: one row per optional field with its `visibility`. Display name and stage are always public.
- `connections` stores a pair with `user_a < user_b`, and at most one row per pair is active (`ended_at` null; partial unique index, migration `0004`). Ending keeps the row; a reconnected pair gets a new one. `contact_shares` has one row per side that granted; contacts show only when both rows exist.
- `attendance` has one writer function. Every change is appended to `attendance_log`, and leaving `confirmed` deletes the person's reconnection consent for that event in the same transaction.
- `event_checkin_codes` stores a salted scrypt hash of the code, never the code. The code is returned once by `PUT /events/{id}/checkin-code`. See "Event-code hashing" below.
- `model_traces` holds ids, counts, cost and latency only.
- `circles.community_tagged` and `community_label` (migration `0002`) mark a circle for people who share a background, such as a country of origin. See Assumptions.

**Event-code hashing (QA-001, operator decision 2026-11-22).** The seeded demo code `CAFE42` must work whatever `SESSION_SECRET` the seed and the server ran with. Codes were an HMAC keyed by `SESSION_SECRET`, so a seed and server with different secrets (or an unset, per-restart random secret) refused `CAFE42`. Codes now use no process secret:

- `hash_event_code` in `app/security.py` draws a 16-byte random salt per code and derives `scrypt(n=2^14, r=8, p=1, dklen=32)` over `checkin:<event id>:<normalised code>`. The stored value is `scrypt$16384$8$1$<salt hex>$<hash hex>` (114 characters). The event id in the input means a hash cannot be copied onto another event.
- `verify_event_code` compares with `hmac.compare_digest`. It fails closed on any other form, including the old 64-character HMAC and any row whose cost parameters differ from the ones this build writes, so a tampered row cannot force a weak or very expensive derivation.
- Normalisation is unchanged: trim, uppercase, spaces and hyphens removed.
- Migration `0003_event_code_salted_hash` widens `code_hash` from 64 to 128 characters and sets `active = false` on every row not in the scrypt form. Those old codes stop working; a host rotates to get a new one, and `python -m app.seed --reset` recreates `CAFE42`. Downgrade deletes scrypt rows (they do not fit 64 characters) before narrowing.
- Rotation, turning a code off, the 7-day expiry window, the order of the checks (missing or off, expired, wrong) and the 5-wrong-codes-per-hour limit are unchanged. The wrong-code limit is checked before any hashing, so a refused request costs no scrypt work.
- Why a slow, salted KDF rather than a plain hash: a code has 31^6 (about 887 million) values. Without a secret, an unsalted fast hash leaked with the database could be reversed in seconds. With scrypt at these settings each guess costs about 16 MB and tens of milliseconds, per event.
- The seed has exactly one check-in code: `CAFE42` on "Founders' Coffee" (`event-coffee`). No other seeded event has a code.

Tables added beyond the SAD entity list: `attendance_log` (US-015 "corrections are recorded"), `checkin_attempts` (the 5-per-hour limit must survive restarts). `faith_matching_optin` is a column on `profiles`, not a table.

## 5. Authorization

One module, `app/services/policy.py`, holds every rule. Routes and services call it and never re-derive a rule. Everything is evaluated live at request time.

| Rule | Function | Test |
|------|----------|------|
| Directory, filters and suggestions show only listed, unblocked people, never the viewer (AC-001, AC-005) | `discoverable_ids` | `test_privacy.py` |
| A request can be sent only to someone visible on some surface (US-007) | `visible_people_ids` | `test_requests_dedupe…`, `test_ac002…` |
| Pair data is not-found to everyone outside the pair, including the admin (MN-006, AC-010) | `connection_for_member` | `test_ac010…` |
| Publication gate on every event endpoint (AC-006, CR-014) | `visible_event`, `published_event` | `test_ac006…` (17 calls × 2 events × 3 personas) |
| Host tools: organiser or co-host of that event only (MD-013) | `managed_event`, `organised_event` | `test_co_hosts…` |
| Staff scope for `matching_only` fields (MD-022, CR-016) | `staff_scope` | `test_ac020…`, `test_cr016…` |
| Member-list visibility (MD-009) | `can_view_member_list` | `test_ac011…` |
| A facilitator is a member of every circle they facilitate (operator decision 2026-11-21) | `viewer_membership`, `member_ids` | `test_facilitator_membership.py` |

**Facilitators are members (operator decision 2026-11-21).** Membership for a facilitator is derived from `circle_facilitators` at read time; no `circle_memberships` row is written. Deriving keeps one source of truth: there is no row to drift when the admin names or replaces a facilitator, and no migration or backfill. Effects:

- `my_membership` on circle cards (`GET /circles`, `GET /discover`) and `GET /circles/{id}` is `"member"` for a facilitator of that circle, whatever row they hold.
- `POST /circles/{id}/join` by a facilitator writes nothing and returns `{"membership": "member"}` (idempotent).
- `DELETE /circles/{id}/membership` by a facilitator returns 409 `facilitator_cannot_leave` ("You facilitate this circle, so you can't leave it."). Handing over facilitation is not built.
- `members` on `GET /circles/{id}` is `CircleMember[]` (`PersonRef` plus `is_facilitator`) and includes the facilitators. `member_count` is the size of the union of `member` rows and facilitators, so a facilitator who also holds a member row is counted once. Blocked people are still removed from a non-manager's list.
- A facilitator never appears in their own circle's Applicants queue, in `pending_applications`, or as an approvable or declinable applicant (404), even with a legacy applicant row.
- No new access. `staff_scope` (MD-022, CR-016) still uses the person's own membership row (`membership_status`), so a co-facilitator who is a member only by facilitation is not a subject for another facilitator's matching-fields view, and a facilitator's legacy applicant row no longer counts as an application there. Member-list visibility for a facilitator was already granted through `can_manage_circle`; the `members` setting now naturally lists the facilitator. Faith and community circles (MN-004) write nothing, as before.

`events.decide` is the only code path that sets `approved`, and it writes the `event_approvals` row in the same transaction. Staff access to `matching_only` fields writes and flushes the access-log row before returning the fields; if the log write fails, the request fails and returns nothing (tested by fault injection).

## 6. Runtime: two CrewAI crews

Resolved runtime: `crewai` (env `AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml`).

| | Suggestion crew | Profile assistant crew |
|--|-----------------|------------------------|
| Agent / task | `peer_matcher` / `suggest_v1` | `profile_drafter` / `draft_profile_v1` |
| Tools | none | none |
| Model | `AI_MODEL_SUGGEST` (default `claude-sonnet-5-5`) | `AI_MODEL_ASSIST` (default `claude-sonnet-5-5`) |
| Effort | `AI_EFFORT` (default `low`) | same |
| `max_tokens` | 3,000 | 1,500 |
| `output_pydantic` | `SuggestionResult` | `ProfileDraftOut` |
| `Task.guardrail` | schema and stop-reason gate, then W08 | schema and stop-reason gate, then W22 |

Shared controls: `Process.sequential`, `allow_delegation: false`, `memory=False`, `max_iter: 2`, `max_retry_limit: 2`, `max_execution_time: 20`, `guardrail_max_retries: 1`, crew `max_rpm: 30`, SDK `timeout` 20 s and `max_retries` 2, and an overall 20 s wall-clock timeout around the kickoff. **No temperature is set anywhere** (adapter deviation recorded in the SAD); the request hook also strips one if a future config adds it. Function-calling mode is not used: there are no tools.

The app refuses to boot when the crew YAML has a key outside the allowlist (so `tools`, `temperature` or `llm` cannot be added in YAML), when `allow_delegation` is not false, or when `max_iter` is above 2 (CR-008, tested).

![Suggestion request: checks before and after one model call](../diagrams/backend-eng/suggestion-sequence.svg)

The editable source of this figure is `project-context/diagrams/backend-eng/suggestion-sequence.html`.

### What reaches each prompt

- **Suggestions (W06, CR-001, CR-002, CR-015)**: the viewer's MD-021 fields; up to 50 people who are listed, not the viewer, not blocked either way and not already connected; up to 20 circles the viewer has not joined. Each person is `{id, citable, rank_only}`: `citable` holds fields marked public, `rank_only` holds `matching_only` fields. Ids are short and opaque (`p01`, `c01`). Names, contact details, database ids, consent and block state are never read by the assembly code. Faith context is included only when both the viewer and the candidate opted in; a faith-tagged circle is offered only when the viewer opted in; a bio that states a faith is held back unless both opted in.
- **Profile assistant**: the author's own text (at most 1,500 characters, checked before the call) and the tag vocabulary. Nothing about anyone else.
- User-written text is wrapped in `<data>` or `<author_text>` tags and the agent is told to treat it as data (CR-003). Before rendering, `guardrails.neutralise` replaces `<` and `>` in user text with the look-alikes `‹` and `›` (and braces with parentheses, as before), so user text cannot close or open a delimiter (SEC-003, 2026-11-22). The prompts themselves are unchanged. W22 compares quotes with the neutralised text the model saw, and the checks map the look-alikes back before matching.

### Output checks

- **W08** (`guardrails.check_suggestions`), per item, fail closed: id in the input set; no duplicate; at least one cited field; every cited field present in the candidate's `citable` set and on the viewer; reason at most 35 words (OQ-B01); no `rank_only` value of the item's own candidate in the reason (tag id, tag label, or any three consecutive words of matching-only free text; code `rank_only_leak`); no faith term unless both opted in; at most 10 items.
- **W08 cross-candidate check (SEC-002, 2026-11-22):** every reason, on a person or a circle, is also checked against the matching-only values of **every** candidate in the prompt (code `rank_only_leak_other`). A value is exempt when it is also public on the item itself or is one of the viewer's own values, because it then reveals nothing about the other person. A three-word run made only of stop words ("from a", "in the") is ignored. The item's own values keep the stricter original check, with no exemptions. After the call, eligibility is evaluated again on fresh data and anyone no longer eligible is dropped (CR-006). If every item is dropped the user gets the fallback.
- **W22** (`guardrails.check_draft`): the model returns an `evidence` quote with each tag, and a tag is kept only when that quote is a verbatim substring of the author's text. Tags whose evidence mentions faith, health or family are dropped. The summary is dropped when it is over 200 characters, mentions a sensitive term, or has fewer than 60% of its content words in the source text.
- **Manual-only tags (EV-003, operator decision OQ-E02 option A, 2026-11-22):** `burnout_wellbeing` and `family_business_balance` are dropped from every assistant draft by tag value, whatever the evidence (code `manual_only_tag`). Only the author can pick them by hand. They are listed in `guardrails.MANUAL_ONLY_TAGS`. The vocabulary has no other faith, health or family tag; `fellowship` is not treated as one (see Open Questions).
- **Sensitive-term matching (EV-001, 2026-11-22):** the faith, health and family lists are curated regular expressions matched as whole terms, with inflections written out. Ordinary words no longer match: *hospitality*, *godown*, *Christmas*, *Temple Street*, *sickle*, *family-size*, *family-run*, *diagnostics*, *children's clothing*, *our partner network*. Real terms still fail closed, and the lists were widened from the eval findings: *halal*, *kosher*, *burned / burnt out*, *family* as a circumstance, *single mum*, *two young children*, *my father*, *my partner* and others. The same lists serve W06 (bio held back), W08 (faith in a reason) and W22.
- **Inflections (SEC-015, 2026-11-23):** each term takes a closed list of suffixes, never an open `\w*`, so the recall that EV-001 lost comes back without its false positives. Caught again: *churchgoer(s)*, *churchgoing*, *godly*, *prayerful*, *religiously*, *worshipper(s)*, *islamist*, *congregational* (faith: W06, W08, W22) and *pregnancies*, *depressive*, *chronically ill*, *sickly*, *cancers* (health: W22). *Faithful*, *chronic cash flow* and every EV-001 false positive stay unmatched.
- **Punctuation folding in the leak checks (SEC-002 hardening, 2026-11-23):** W08's own and cross-candidate leak checks compare reason and value after turning every run of punctuation into one space (`guardrails._flat`; underscores kept). *cash-flow* now matches *cash flow*, and "a failed, launch" matches "a failed launch". A value made only of punctuation yields no needle. Sensitive-term matching and the W22 quote check are unchanged.
- A refusal or a truncated response (`stop_reason` of `refusal` or `max_tokens`) counts as a failure (CR-005).

### Traces and controls

- One record per AI request is written to `model_traces` and appended to `project-context/2.build/logs/model-traces.jsonl`: trace id, crew, task id (prompt version), model, effort, prompt ids in and out, dropped items with reason codes, model calls, schema failures, stop reason, tokens, cost, latency, and a SHA-256 of the rendered prompt. No prompt text or profile content is stored (CR-013). A trace write failure is logged as an alert and does not block the user.
- **Atomic reservation (SEC-001, 2026-11-22).** `controls.reserve` runs every check before a model call in one short transaction that holds a Postgres advisory lock (`pg_advisory_xact_lock`), then inserts the request's trace row with `outcome = pending` and the **worst-case cost** of the request. Concurrent requests therefore see each other. When the call ends, `write_trace` updates that same row with the real usage. If no call was attempted (no candidates, an assembly error, or a full process queue), `release` deletes the row. If an unexpected error happens after the call, `finish` settles the row as a fallback and keeps the reserved cost.
- **Worst-case cost** (`runtime.worst_case_cost`): 2 calls, each with an input bound written to the prompt cache (1.25×) plus `max_tokens` of output. Suggestions: 20K input tokens, about **US$0.16**. Assistant: 3K input tokens, about **US$0.045**. These are reserved only while the call runs.
- **Rate limit**: 10 per hour per user per action, counted from `model_traces` **including pending reservations**, so it is counted when the request is reserved and survives restarts. Refusals for the rate limit or for a request already in flight are not traced, so they never use up the allowance.
- **One request in flight per user and action.** A second suggestion (or draft) from the same user while the first is running gets the existing `ai_unavailable` fallback straight away, with no call (HTTP 200, same shape as before). One user can still draft while a suggestion runs.
- **Bounded queueing.** At most 8 pending reservations across all users and processes (`MAX_IN_FLIGHT`), and at most 8 kickoffs running or queued per process (`runtime.MAX_IN_PROCESS`, 4 executor workers). Extra requests get `ai_unavailable` with no call.
- **Stale reservations.** A pending row older than 180 s stops blocking its user and the in-flight cap, so a crashed worker cannot lock anyone out. Its reserved cost stays charged.
- **Spend breaker**: the sum of `cost_usd` in `model_traces`, **including reserved worst cases**, against `AI_SPEND_CAP_USD`. A request is admitted while the sum is below the cap, so a burst near the cap overshoots by at most one reserved worst case. Cost is computed from API `usage` with the list prices in `runtime.PRICES`.
- **Timeouts: cancelled or charged.** On the 20 s timeout, a kickoff still queued is cancelled, so no call is made and nothing is charged. A kickoff already running cannot be stopped, so its row is charged at least the reserved worst case; when the worker finishes, `settle_late` replaces that with the real usage and writes a `late_settle` line to the JSONL log. No timed-out call is recorded at US$0.
- **Two-call bound (EV-002, CR-005, 2026-11-22).** The request hook counts `/messages` requests per kickoff and refuses a third before it leaves the process (`CallBudgetExceeded`). This covers CrewAI's own output-conversion retry, which used to make a third call outside the guardrail retry count. The bound counts attempts, so an SDK retry after a 5xx also uses it. Such a run fails as `call_budget` and the user gets the fallback. The JSONL trace line has `blocked_calls` and `reserved_usd`.
- **DB connections.** The AI paths commit their read-only request transaction before reserving, before the model call and before the trace write (`controls.free_connection`). A thread then holds at most one pooled connection, and none during the model call. Without this, a burst of 15 requests exhausted the 15-connection pool.
- **Circuit breaker**: 5 consecutive failures within 5 minutes switch AI off for 10 minutes (in memory, per process). A full queue is not counted as a failure.
- `/admin/metrics` rates leave out pending rows; the spend figure includes their reserved cost.
- No API key, any error in candidate assembly, a timeout, a second schema failure, or a refused third call: no partial list is shown; the user gets the fallback.
- **Why a DB-backed reservation rather than an in-process lock (2026-11-22):** the deploy target is a single container, where an in-process lock would work today. The reservation lives in Postgres because the rate limit and spend cap are already counted there. It keeps working if the container runs several uvicorn workers or a second replica, and it survives a restart. It costs one short locked transaction per AI request (milliseconds), against a 4 to 12 s model call.

## 7. OQ-A03 verification (2026-11-16)

Verified live with `crewai` 1.15.41 and `anthropic` 0.73.0, by recording the HTTP requests CrewAI sends.

| Question | Result |
|----------|--------|
| Can it call `claude-sonnet-5-5` without `temperature`? | **Yes.** CrewAI sends `temperature` only when one is configured. HTTP 200, `stop_reason: end_turn`. |
| Does it pass structured outputs? | **Yes, by an older route.** For Sonnet 5.5 it sends `output_format` with the beta header `structured-outputs-2025-11-13`. The API accepted it and returned schema-valid JSON. `output_format` is the deprecated spelling of `output_config.format`. |
| Does it pass `effort`? | **No.** CrewAI has no field for it. The backend adds `output_config.effort` through CrewAI's request-interceptor hook; the API accepted it. |
| Haiku 5.5 challenger | **Works.** CrewAI does not recognise the id for native structured output and uses a forced `tool_choice` instead. The API accepted it today. |
| Model calls per kickoff | One `messages` call plus one free `count_tokens` call. |
| Is the pinned SDK too old? | **No.** No upgrade and no call outside CrewAI is needed. |

Two things to watch at the next dependency or model change: the deprecated `output_format` parameter on the Sonnet path, and forced `tool_choice` on the Haiku path (the current Sonnet and Opus models already reject forced tool choice). Either would show up as schema failures and fallbacks, not as wrong output.

Live smoke run on the seed data, Sonnet 5.5 at `effort: low` (3 suggestion calls and 2 draft calls, about US$0.03 in total):

| | Latency | Cost per call | Notes |
|--|---------|---------------|-------|
| Suggestions (7 to 8 candidates) | 4.5 to 5.2 s | US$0.004 to 0.008 | With the first prompt, 3 of 9 items were dropped for exceeding 25 words. The prompt now asks for 20 words; the next run dropped none. |
| Profile draft | 3.5 to 4.2 s | US$0.002 warm, about US$0.010 on a cold cache | The injected "ignore previous instructions" line and the church mention produced no tag. One industry tag was dropped because its evidence was not verbatim. |

These are single runs on 13 personas, not the eval. The SAD sizing (50 candidates, about 8.5K input tokens) and the EC table are for `@qa.eng` `*run-evals`.

## 8. Tests

`uv run pytest -q` → **402 passed** (2026-11-29, slice 1; 193 before it; 190 on 2026-11-23 after SEC-015 and the SEC-002 punctuation hardening; 160 on 2026-11-22, previously 93), against a real Postgres database `peers_test` that the test session creates and migrates with Alembic. Each test starts from a fresh seed. A full run also fails when any of the 88 API operations has no test that gets a 2xx from it (route-coverage check in `tests/conftest.py`).

| File | Covers |
|------|--------|
| `test_contract.py` | OpenAPI file is current; one error envelope; SAD §4 endpoints declared; no booking or payment path (MN-009) |
| `test_session_and_profile.py` | Demo code gate and its rate limit; forged, tampered and missing cookies; actor id in body, query or header (MN-011, EC-016); MD-001; MN-001, MN-016 |
| `test_privacy.py` | AC-001, AC-003, AC-004, AC-005, AC-010, AC-013, AC-019; request dedupe; decline privacy; reports |
| `test_events.py` | AC-002, AC-006, AC-021, AC-022, AC-023; co-hosts; MN-001, MN-007; attendance log; code hashing, rotation, expiry and the 7-day window; QA-001 (seed under one `SESSION_SECRET`, check in under another or none; salt, event binding, legacy and weakened hashes refused) |
| `test_circles_and_admin.py` | AC-011, AC-012, AC-020; CR-016 fail-closed; faith-tagged circles (MN-004); funnel metrics against hand counts (MP-005) |
| `test_facilitator_membership.py` | Facilitators are members (operator decision 2026-11-21): reported membership, join no-op, leave refused, member list and count, no ghost applications, no new staff access, nothing written for community circles |
| `test_guardrails.py` | W08 and W22 fault injection: bad ids, uncitable fields, rank-only leak, faith reason, length, untraceable tags, sensitive content. Added 2026-11-22: SEC-002 cross-candidate leak (the security probe case) and its exemptions; SEC-003 delimiter break-out; EV-001 false positives (13 cases) and true positives from the gold sets (28 cases); EV-003 manual-only tags and sensitive summaries. Added 2026-11-23: SEC-015 true positives for 15 inflected terms (faith terms through the W06 bio hold-back, W08 and W22; health terms through W22) and the 10 EV-001 false positives through `mentions_*` and W08; SEC-002 punctuation variants (own and cross-candidate) and a punctuation-only value |
| `test_spend_and_call_bounds.py` (new, 2026-11-22) | SEC-001: 15 concurrent requests from one user → 1 model call (limit 10); burst at US$19.99 of US$20 → 1 call, overshoot within one reserved worst case; drafts serialised per user; suggestion and draft independent; global in-flight cap and stale reservations; timed-out running call charged then settled late; cancelled or refused call costs nothing; error after the call still charges; no candidates releases the reservation; worst-case arithmetic. EV-002 and runtime: real CrewAI against an in-process fake Anthropic transport (no network): invalid output → exactly 2 `/messages` calls (was 3); valid output → 1 call; full process queue → no call; timeout while running → `running_late` and a late settle; timeout while queued → cancelled with no call |
| `test_ai.py` | AC-007, AC-008, AC-009, AC-017, AC-018; prompt contents (CR-001, CR-002, CR-015); display-time re-check; rate limit; spend cap; circuit breaker; missing key; crew config refusal (CR-008); the request hook; cost arithmetic |
| `test_connection_end.py` (2026-11-29) | CR-021, AC-026, US-027: who may end a connection, everything lost at once, remover's rows gone and the other's kept, check-ins reduced to number and `met`, funnel unchanged by ending and reconnecting, all-or-nothing, five writes racing a removal, the opposite order |
| `test_crypto.py` (2026-11-29) | CR-019: round trip, fresh nonce, moved, truncated and altered ciphertext, rotation, wrong key, ten malformed `JOURNAL_KEYS` values refuse to boot without printing the key |
| `test_journal_access.py` (2026-11-29) | CR-018, AC-024: every journal route (list asserted against the contract) for the pair-mate, admin, facilitator, host, outsiders, removed, blocked, forged and signed-out actors |
| `test_journal.py` (2026-11-29) | US-026, AC-027: save, edit, complete, delete, limits and their words, counts without decrypting, no plaintext in any table, unreadable rows, past connections, hiding on block |
| `test_journal_isolation.py` (2026-11-29) | CR-020, AC-025: static import and reachability checks, byte-identical suggestion input, Discover, Directory and funnel with and without notes; CR-026: canary across success, validation, crash and database error; `no-store`; no model |
| `test_prep_reflection_export.py` (2026-11-29) | US-028, US-029, US-030, CR-022, AC-028: card contents and labels, nothing from the other person's check-ins, AI off, public interests only, export field by field, no log row no file |

Also passing: `ruff check`, `ruff format --check`, `mypy --strict app`, `alembic check`, `docker build`, and the built image booting against Postgres.

## 9. Not built, and known gaps

- **Evals**: see `project-context/2.build/evals.md` (`@qa.eng`, 2026-11-22: EC-001 to EC-016 results, findings EV-001 to EV-005, rollback criteria in §6.4, and Production Monitoring Recommendations). The prompts are `suggest_v1` and `draft_profile_v1`; any change is a new version and a re-run (swap-as-release rule). The 2026-11-22 fixes change no prompt, but they change the checks and the call path, so `evals.md` §6.4 asks for a targeted re-run.
- **Paraphrase leakage** of `matching_only` values in reasons, and paraphrased invention in summaries, are only partly caught by the deterministic checks. They are eval-gated (EC-004, EC-007).
- **W22 is strict**: a correct tag whose evidence is not a verbatim quote is dropped. This protects EC-004 and may lower EC-002. The eval will show whether the trade is right.
- **Refusal fallback to another model** is not configured. A refusal becomes the filter or manual fallback, as the SAD specifies.
- **Session-held drafts and the circuit breaker are in process memory.** They are lost on restart and are not shared between replicas. The SAD lists moving drafts to a table as the scaling path.
- **Client disconnect** does not cancel a running model call; the result is discarded and the trace is still written.
- **A running call cannot be stopped on timeout.** Python cannot cancel a running thread. The call is charged at the reserved worst case and settled when it finishes (SEC-001). It still holds one of the process's 8 slots until then.
- **The suggestion-sequence figure** in §6 predates the reservation step and the late settle. It is still right about the order of the checks, but does not show them.
- **Paraphrase of another candidate's matching-only value** is not caught (only exact values and three-word runs, after punctuation folding, are). It is part of the EC-007 residual.
- **Sensitive-term lists are closed lists.** An inflection that is not written out, such as *worshipfully* or *godfearing*, still passes (hyphenated compounds such as *cancer-stricken* are caught); paraphrase remains eval-gated (EC-006). The eval checker's own word list in `backend/evals/checks/assistant.py` still uses the `hospital` stem (EV-006); it belongs to `@qa.eng` and was not changed.
- **Admin actions on a report** (OQ-10), request expiry (OQ-06), circle capacity, member removal and handing over facilitation (OQ-04) are not built. The endpoints for them do not exist. A facilitator therefore cannot leave their own circle.
- **Future Work stubs**: none were needed. Booking, payments, chat, notifications and connectors have no endpoint, and a test asserts the booking and payment paths are absent.
- **Trace file in a container**: `TRACE_LOG_DIR` defaults to a path relative to the repo. The image (`backend/Dockerfile`) sets `TRACE_LOG_DIR=/srv/logs`, which is ephemeral: the JSON-lines file is lost when the container is replaced. The `model_traces` table is the durable record.
- **API docs off by default (SEC-011, 2026-11-28)**: `/docs`, `/redoc` and `/openapi.json` are served only when `API_DOCS_ENABLED=true` (`app/settings.py`, `app/main.py`); otherwise they return 404. Leave it unset (or `false`) in production; set it to `true` in `backend/.env` for local development. `scripts/export_openapi.py` calls `app.openapi()` directly and is unaffected. Test: `tests/test_api_docs.py`.

## 10. PRD v1.3 slice 1 (2026-11-29, branch `slice-1-journal`)

### Endpoints

| Endpoint | Notes |
|----------|-------|
| `POST /connections/{id}/remove` `{"confirm": true}` | 204. Pair members only, else 404. CR-021 |
| `GET /connections`, `GET /connections/{id}` (changed) | New `journal {notes, open_items, done_items}` for the actor, counted without decrypting (OQ-UX12). Zero while the actor blocks the person |
| `GET /connections/{id}/journal` | Own `notes` (newest first) and `items` (open oldest first, then done); `hidden_by_my_block`; `totals {notes, items}`, true even while hidden, for the end-connection warning |
| `POST`, `PUT`, `DELETE /connections/{id}/notes[/{note_id}]` | 422 `note_too_long`; 409 `note_limit`, `blocked_by_you`, `unreadable` |
| `POST`, `PUT`, `DELETE /connections/{id}/items[/{item_id}]` | `PUT` takes `{text, done}`; 422 `item_too_long`; 409 `item_limit`, `blocked_by_you`, `unreadable` |
| `GET /connections/{id}/prep` | Template card; 409 `blocked_by_you` |
| `GET /journal/past`, `DELETE /journal/past/{connection_id}` | Ended connections with kept rows; name and dates only |
| `GET /journal/reflection` | Four figures and at most two public interests |
| `POST /journal/export` `{"format": "md" or "json", "confirm": true}` | Attachment; 409 `nothing_to_export` |

### How the controls are met

- **CR-018**: every query in `services/journal.py` filters on the actor. No journal path or body takes an author. Another person's id and an unknown id give the same 404.
- **CR-019**: AES-256-GCM, 12-byte random nonce stored before the ciphertext, `key_id` per row, associated data `table|row|author|connection`. `JOURNAL_KEYS` is `<id>:<base64 of 32 bytes>`, comma separated; the highest id encrypts. `create_app` refuses to start without a valid value, and no error prints it.
- **CR-020**: checked by imports and by reachability, so an indirect import fails too.
- **CR-021**: one transaction. Every pair write (note, item, contact share, check-in, removal) takes the connection row with `FOR UPDATE` and re-reads `ended_at`, so it either finishes before the removal or gets 404. The remover's check-in `updated_at` is set to the connection's start date, because it is a date too. Deleting one's own kept rows needs no active connection.
- **CR-022**: `JournalFile` is the allowlist; the log row is flushed before the file is built and committed before it is sent.
- **CR-026 (journal)**: routes tagged `journal` get `Cache-Control: no-store` on every response, errors included. An unexpected exception on them is logged by class and trace id and stops there, because re-raising would make uvicorn print the traceback. The engine runs with `hide_parameters=True`.
- **Migration `0004`**: checked up, down and up on a scratch database; `alembic check` shows no drift. Downgrade is refused while any ended connection exists.

### Test-first record

CR-021 tests: 17 failed, 4 passed before the feature (the 4 that passed only expect a 404). CR-018 tests: 2 failed and 110 errors before any journal route. Sixteen deliberate faults (author filters, row lock, active-only list, share and consent deletion, check-in scope, associated data, own-rows filters in card, reflection and export, hiding, one-way block on lists and on the page, `no-store`, log guard) were each caught by a test. A seventeenth, adding the author's own id to the hidden set, changes no behaviour and was not caught.

### SAD points not followed, or not specified

1. **CR-020 import list.** `services/connections.py` imports the journal and is not on the list. Ending a connection must delete journal rows in its own transaction (CR-021), and OQ-UX12 needs counts. The four forbidden modules still cannot reach it, even indirectly.
2. **Migration reversibility (SAD §5).** The SAD says reversible until the first reconnect. Dropping `ended_at` would make ended connections active again, so downgrade is refused from the first *ending*.
3. **`PrepCard` (SAD §2).** Only `mode: "template"` is in the contract and there is no `fallback` field, so nothing hints at AI (ux.md §10). Slice 4 widens it. The SAD's "public fields on the connection page" appear as questions, as ux.md §10.3 has it, with no separate profile section.
4. **`prep_consents`.** The table exists and removal clears it. Nothing writes to it, and the block rule (CR-023) is slice 4.
5. **Export of check-ins from ended connections.** Who ended a connection is not stored, so a remover's cleared check-ins cannot be told apart by themselves. They are exported only for ended connections where the author still keeps a note or item. A person who was removed and kept no notes therefore does not get those check-ins in the file.
6. **Writing while the author blocks the person** is refused (409). The SAD covers reads, export and reflection only. Deleting own rows still works.
7. **Stale requests (US-027 AC7).** A declined request from before the pair connected would silently swallow a later new request (OQ-06 reuse). Removal sets such rows to `withdrawn`. Not in CR-021.
8. **Access logs.** "The remover's id is not stored" holds for the tables. The host's access log still holds the request path and visitor address, as for every request.
9. **Done items** have no limit; MD-026 limits open items only.
10. **Key rotation**: old rows stay on their old key until edited. There is no re-encryption command, so an old key must stay listed.

### For the next personas

- `@frontend.eng`: done 2026-11-29 (`frontend.md` §12): `schema.d.ts` regenerated, the 13 operations and `journal` are in the client and mock.
- `@devops.eng`: `JOURNAL_KEYS` must be set in Railway **before** this is promoted, or the new backend will not start. `seed --reset` deletes every note. The eval runner and `scripts/export_openapi.py` load the app, so they need it in `backend/.env` too.
- `@security.eng`: CR-018 to CR-022 and CR-026 (journal) are ready to check.
- OQ-A14 is closed by the catch-up log (§11).

## 11. Catch-up log (SAD change 2026-11-29, built 2026-11-30)

Where §10 says "check-in", this section is current.

- **Data**: `catch_ups` (one author, `on_date`, `rating`; RLS on) replaces `follow_up_reports`. Migration `0005` was run up, down and up on a scratch database with six kinds of old row: a range becomes its end, an update time becomes the Hong Kong day, a future date becomes today, a "did not meet" row is dropped, a remover's cleared row keeps no date. `alembic check` shows no drift.
- **API**: `POST` 201, `PUT`, `DELETE` 204. Refusals: 422 `date_in_future`, 409 `catch_up_same_day`, 409 `catch_up_limit` (100). `Connection.catch_ups` holds the actor's own entries only. `Reflection` has `catch_ups` and no `times_met`; `ExportConnection.catch_ups` holds `on_date` and `rating`.
- **CR-029**: every query in `services/catch_ups.py` filters on the actor. Tests: every outsider, the pair-mate and the admin get the same 404 as for an unknown id, and 17 responses to three other people are byte-for-byte equal before and after Sam logs.
- **CR-021**: `clear()` blanks the remover's date, rating and both times; the entry still counts.
- **Funnel**: per pair, the higher of the two people's counts over active and ended rows. A count can fall when someone deletes an entry; ending a connection never lowers it.
- **Test-first**: the new test file failed on import before the feature existed. Eleven deliberate faults, all caught.
- **Not followed**: none. **Deploy**: the old endpoint is gone, so backend and frontend must be promoted together, and an older frontend cannot log a catch-up. The local `peers` database is still on the earlier migration.

## 12. Avatar number (PRD v1.3 slice 2, ux.md §12.8, built 2026-11-30)

The data part of US-034 only, pulled forward by the operator. No picker, no upload, no write endpoint.

- **Data**: `users.avatar`, an integer, null by default, `CHECK` 1 to 99. It is not a profile field, so it has no visibility, cannot be cited and is outside `MATCHING_FIELDS`.
- **Migration `0006`**: adds the column and sets it for the 13 demo people by their fixed seed ids; any other user keeps null. Tested with a seeded database taken down to `0005` and up again: the same numbers as a fresh seed, and a non-seed user untouched. Downgrade drops the column. `alembic check` shows no drift.
- **Order**: drawn once, unseen, with `random.Random(20261130).sample(gallery, 13)` and kept as a literal in `app/seed.py` (`AVATARS`, by position) and in `0006` (by id). No repeats were needed. A test rotates every name, stage and field between the people and no number moves (MN-025).
- **API**: `PersonCard.avatar` (so also on connections, requests, reconnect lists and suggestions). `PUT /me/profile` refuses the key (422).
- **MN-025**: the prompt payload holds no avatar; changing every avatar leaves the Discover order and the payload identical.
- **Test-first**: `tests/test_avatars.py`, 8 tests, all failing before the column existed. Suite: 425 passed (417 before).
- **Not followed**: none. **Deploy**: backend first or together; an older frontend ignores the field, and an older backend makes the new frontend show initials. The local `peers` database was not migrated.

## Sources

- `project-context/1.define/sad.md` (v1, 2026-11-15): Work Ownership, Pattern Decision, Model and Context Strategy, Control Register, §2, §4, §8, §9.
- `project-context/1.define/prd.md` (v1.2), `system-description.md`, `user-stories/US-001` to `US-025`, `ux.md` (approved).
- `project-context/2.build/setup.md` (§3 versions, §8 spec drift).
- `project-context/2.build/security.md` (2026-11-22: SEC-001, SEC-002, SEC-003 and the two scratchpad probes; SEC-015 and the SEC-002 hardening note; SEC-011 on 2026-11-28) and `project-context/2.build/evals.md` (2026-11-22: EV-001, EV-002, EV-003, OQ-E02, §6.4 rollback criteria, `assistant_sensitive.jsonl` gold cases X01 to X06).
- `.claude/rules/adapter-crewai.md`, `.claude/rules/aamad-core.md`, `aamad.config.yml`.
- Installed package source read for OQ-A03: `crewai/llms/providers/anthropic/completion.py` (1.15.41).
- Model prices: `claude-api` skill reference, cached 2026-11-03 (Sonnet 5.5 US$2 / US$10 per million tokens, cache read US$0.10; Haiku 5.5 US$0.10 / US$0.50).

## Assumptions

- **Tag vocabulary.** The Define artifacts require a fixed vocabulary and do not list it. `app/domain/vocab.py` defines 15 interests, 11 challenges, 10 looking-for values, 13 industries, 4 coarse areas, 3 meeting modes and 3 time windows. The operator can change the lists; the eval gold set should be written against the final ones.
- **Declines (OQ-06 default).** A declined request stays visible to its sender as sent. Sending again reuses the same row and does not notify the recipient again. The sender can withdraw it from their own view.
- **Blocks and connections.** A block hides contact details both ways on an existing connection and closes pending requests between the two. The connection stays in both lists, so the blocked person is not told.
- **Filters match public fields only.** Filtering on a `matching_only` field would let a viewer infer it.
- **"Shared field" in W08** means the cited field is present on both sides, as the SAD words it, not that the values are equal. This keeps complementary matches (someone seeking a mentor and someone offering to mentor).
- **Per-field visibility defaults**: `public`, except `faith_context`, which defaults to `matching_only`.
- **SEC-001 limits (2026-11-22)**: one request in flight per user and action; 8 in flight in total; 8 running or queued per process; stale after 180 s (covers the SDK's own retries: 20 s × 3 attempts × 2 calls). These are sized for a demo with a few dozen viewers. They are constants in `controls.py` and `runtime.py`, not environment values.
- **EV-002 bound counts attempts**: a 5xx retry by the Anthropic SDK uses one of the two calls. This keeps `model_calls ≤ 2` provable from the trace, at the cost of a slightly higher fallback rate when the API is overloaded.
- **Community circles (operator decision, 2026-11-17).** People who share a background, such as a country of origin, bond by joining a circle; origin is not a profile field. A community-tagged circle is found by browsing (`GET /circles?community_tagged=true`) and is never placed in the suggestion prompt, so origin cannot influence ranking. Joining writes a membership row only. There is no origin filter on people. The seed has one example, "Filipino Founders in Hong Kong". This follows the faith-tagged circle pattern (MD-010) and adds no model input, so MD-021 is unchanged.
- **Circle creation** is admin-only, and the admin names the facilitator (PRD assumption, OQ-04).
- **Facilitators are members (operator decision 2026-11-21).** A facilitator is a member of every circle they facilitate, derived from `circle_facilitators` (see §5). This partially answers PRD OQ-04 (facilitator powers). It grants no access beyond being listed and counted.
- **Events are visible to signed-in users only** (OQ-05 is open; there is no anonymous access anywhere).
- **Cancelled events** keep their detail page and leave the listing.
- **Demo access fails closed**: with `DEMO_ACCESS_CODE` unset nobody can sign in. With `SESSION_SECRET` unset a random secret is used and sessions end on restart. Event check-in codes do not use `SESSION_SECRET` (QA-001).
- **Funnel units** (MD-016 names the units but not the denominators): opportunities = confirmed attendances at ended events, over registrations for those events; event opt-ins over opportunities; directory opt-ins over people; requests over people; acceptances over requests; first catch-ups over connected pairs; second catch-ups over pairs with a first.
- **Diagram gaps**: the data-model figure leaves out 13 supporting tables, listed on the figure.

## Open Questions

- **OQ-B04 (2026-11-22): `fellowship`.** The operator's OQ-E02 decision names `burnout_wellbeing` and `family_business_balance`. `fellowship` is not faith-specific in the Define artifacts (system-description, US-011), so the assistant may still draft it when its evidence passes the sensitive-term check. If the operator wants it manual-only too, add it to `MANUAL_ONLY_TAGS` (one line and a test).
- **OQ-B05 (2026-11-22): the input-token bound for the reservation.** 20K tokens for suggestions is an estimate. The eval measured 11.9K at about 10 circles and has not run at the full cap (50 people and 20 circles). If a real prompt is larger, the transient reservation under-reserves, but the settled cost is always the real one. `@qa.eng`'s worst-case cost run (evals.md Future Work) should confirm or raise it.
- **OQ-B06 (2026-11-22): in-flight refusals reuse `ai_unavailable`.** A second click while the first request runs gets "This didn't work just now. Nothing was lost." A dedicated code ("Still working on your last request") would be clearer, but it changes the API contract and the UI copy, so it was not added.

- ~~**Spec drift for `@system.arch`**~~ Resolved 2026-11-17: the operator accepted all six items and the SAD was updated to match (see the SAD Audit). The items were:
  1. SAD §4 names "LiteLLM" as the model layer; the build uses CrewAI's native Anthropic provider (already reported in setup.md §8). OQ-A03 can be closed with the results in §7.
  2. SAD §2 says `effort` is set in the crew config; CrewAI has no such setting, so it is an env value applied by a request hook.
  3. SAD §2 `ProfileDraft` is flat; the model-facing schema adds an `evidence` quote per tag for W22. The API shape is still the flat one.
  4. The error envelope has two extra optional keys, `fields` and `retry_at`.
  5. SAD §4 lists `SESSION_SECRET`-style names only; the backend adds `AI_EFFORT`, `COOKIE_SECURE` and `TRACE_LOG_DIR`.
  6. SAD §4 says the rate limit is per session; it is per user, which is stricter.
- **KIV for `@product-mgr`: languages spoken** as a profile tag (for example Cantonese, Mandarin, English, Tagalog). The operator parked this on 2026-11-17. It would be a new profile field and a new permitted matching field, so it needs a PRD and MD-021 change before any build. A country-of-origin profile field was considered and not chosen.
- ~~**OQ-B01** Should a reason over 25 words be dropped or the limit relaxed?~~ Resolved by the operator 2026-11-21: keep about 25 words as the target in the prompt (the task prompt still asks for 20); the guardrail drops only reasons over **35** words (`REASON_MAX_WORDS`); reasons are never truncated. **Spec drift for `@system.arch`:** SAD §2 and §4 still say "reason ≤ 25 words".
- ~~**OQ-B02** Confirm or change the tag vocabulary.~~ Resolved by the operator 2026-11-21: added industries `property_construction` and `beauty_fashion`, and challenges `burnout_wellbeing` and `family_business_balance`. A "faith and work" challenge tag was proposed and **not added**: it would carry faith to the suggestion model without the faith opt-in (MN-004, MD-021); the opt-in `faith_context` field covers it. English-only labels stay for the MVP. The vocabulary is now frozen for `@qa.eng` gold sets.
- **Spec drift for `@product-mgr` / `@system.arch` (2026-11-21):** the PRD defines a facilitator (§ personas, "manages a circle's details, admissions and member-list visibility") without saying they are a member, and OQ-04 (facilitator powers) is open. The operator decided a facilitator is a member of every circle they facilitate and cannot leave it. The PRD, the SAD data-model notes and OQ-04 do not yet say so; they were not edited.
- **Security note for `@security.eng` (QA-001, 2026-11-22):** CR-017 says the code is stored hashed. It was keyed by `SESSION_SECRET`; it is now a per-code salted scrypt hash with no secret (see §4). Trade-off: a leaked database plus offline guessing is now bounded by scrypt cost rather than by secrecy of `SESSION_SECRET`. A 6-character code from a 31-letter alphabet is a short secret, so an attacker with the DB who targets one event can still recover its code with enough compute (roughly 887 million scrypt calls worst case). Mitigations already in place: codes expire 7 days after the event, hosts can rotate or turn them off, and online guessing is limited to 5 wrong codes per hour per user. Please verify CR-017 against this and record whether a pepper (a separate secret that does not gate the demo) is wanted after the MVP.
- **OQ-B03** `TRACE_LOG_DIR` in the container, and whether `model-traces.jsonl` should be committed. It is git-ignored for now.

- **Admin self-approval (operator decision 2026-11-21): accepted as is.** The admin can grant themselves the organiser role (`PUT /admin/users/{id}/roles`) and approve an event they drafted; no guard is added for the MVP. Recorded so `@security.eng` treats it as an accepted risk, not an oversight.
- **Circle cards for the admin (operator decision 2026-11-21):** cards in the Circles list still show Join / Ask to join to the admin; only the circle page hides it (H-011). No `can_manage` field added to `CircleCard`.

## Audit

- 2026-11-16 — persona: `backend-eng` — action: `*develop-be` (with `*define-runtime`, `*implement-endpoint`, `*stub-nonmvp`, `*document-backend`) — output: `backend/**`, `project-context/2.build/backend.md` — runtime resolved: `crewai` (env `AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml`) — mode: greenfield.
- Runtime controls: models `claude-sonnet-5-5` for both crews (operator decision OQ-A02); `effort: low`; **no temperature** (rejected by 5.5-generation models; SAD adapter deviation); `max_tokens` 3,000 and 1,500; `max_iter` 2; `guardrail_max_retries` 1; `max_retry_limit` 2; `max_execution_time` 20 s; `max_rpm` 30; `memory=False`; no tools; sequential process; function-calling mode not used.
- Versions: `crewai` 1.15.41, `anthropic` 0.73.0, `fastapi` 0.163.0, Python 3.12.13, Postgres 16.
- Model calls made in this session: 4 probe calls for OQ-A03 (2 Sonnet 5.5, 2 Haiku 5.5), 2 debug calls and 5 smoke calls through the API. Estimated total spend under US$0.10, counted against the US$20 cap. Three earlier smoke attempts failed before reaching the API and cost nothing. The automated tests make no model call.
- Prompt Trace: the rendered prompts are not stored, by design (CR-013 stores ids and a SHA-256 of the prompt). The prompt templates are `backend/app/crews/config/agents.yaml` and `tasks.yaml`.
- Local actions: started Docker Desktop and `docker compose up -d db`; created the databases `peers` (migrated and seeded) and `peers_test`. No deploy. Nothing was committed.
- 2026-11-16 — persona: `backend-eng` — action: `*draw-diagram` — files: `project-context/diagrams/backend-eng/data-model.html`, `data-model.svg` — type: er — `diagram-design` commit `0b9b10cab3dbf695642fa1a6c4b4f60df9083689` — self_check OK; rendered and checked by eye.
- 2026-11-16 — persona: `backend-eng` — action: `*draw-diagram` — files: `project-context/diagrams/backend-eng/suggestion-sequence.html`, `suggestion-sequence.svg` — type: sequence — `diagram-design` commit `0b9b10cab3dbf695642fa1a6c4b4f60df9083689` — self_check OK; rendered and checked by eye.
- 2026-11-16 — persona: `backend-eng` — action: `sync-docs` — operator approved all five descriptive updates; applied to `project-context/2.build/setup.md` (§1, §3, §4, §5). Spec drift is listed under Open Questions for `@system.arch`.
- 2026-11-17 — persona: `backend-eng` — action: `*develop-be` (tests) — added success-path tests for `POST /requests/{id}/decline` and `DELETE /events/{id}/attendance-claims/me`, and a route-coverage check; 79 tests pass. No application source changed, so no doc sync was needed.
- 2026-11-17 — persona: `backend-eng` — action: `*implement-endpoint` (update) — community-tagged circles: two columns on `circles` (migration `0002_community_circles`), `community_tagged` and `community_label` on the circle schemas, a `community_tagged` filter on `GET /circles`, exclusion from the suggestion candidate set, one seeded example; `backend/openapi.json` re-exported; 80 tests pass. No model call made.
- 2026-11-17 — persona: `backend-eng` — action: `sync-docs` — Doc sync: no updates (setup.md states no fact this change made false).
- 2026-11-21 — operator decisions OQ-B01 and OQ-B02 applied in the main session (no persona epic): `vocab.py` (4 tags, `REASON_MAX_WORDS` 35), `discovery.py` field description, `test_guardrails.py`, `openapi.json` and `frontend/lib/api/schema.d.ts` regenerated, frontend mock vocabulary. Prompts unchanged, so no model call and no eval needed. `uv run pytest -q` 80 passed; frontend tsc, lint, Playwright 61 passed / 2 skipped, visual 27 passed.
- 2026-11-21 — operator decisions from `integration.md` D-1 and D-2 applied in the main session: wrong-code limit per visitor (`X-Forwarded-For`), `seed --reset` keeps `model_traces`. pytest 82 passed. No model call.
- 2026-11-21 — persona: `backend-eng` — action: `*implement-endpoint` (update) — operator decision: a facilitator is a member of every circle they facilitate. `policy.py` (`viewer_membership`, `member_ids`; `membership_status` ignores a facilitator's legacy applicant row), `discovery.py` (`my_membership`, `member_count`), `circles.py` (join no-op, leave 409 `facilitator_cannot_leave`, members include facilitators, applicant queue excludes them), `schemas/circles.py` (`CircleMember.is_facilitator`), `routes/circles.py` (409 on leave). `backend/openapi.json` re-exported; `frontend/lib/api/schema.d.ts` regenerated. No migration. ruff check, ruff format --check, mypy: clean; `uv run pytest -q` 89 passed. Runtime resolved: `crewai`. No model call.
- 2026-11-21 — persona: `backend-eng` — action: `sync-docs` — operator approved doc updates for this change in advance. Reviewed `setup.md`, `frontend.md`, `integration.md`, root `README.md`: no sentence made false (integration.md scenario 9 still holds: Felix sees Ken and Ravi under Applicants). Only this file was updated. Spec drift (PRD OQ-04) listed under Open Questions.
- 2026-11-22 — persona: `backend-eng` — action: `*implement-endpoint` (update) — operator-approved fix for QA-001: event check-in codes no longer depend on `SESSION_SECRET`. `app/security.py` (`hash_event_code` now salted scrypt; new `verify_event_code`, constant-time, fails closed on legacy or re-parameterised hashes), `app/services/events.py` (verify via `verify_event_code`), `app/db/models.py` (`code_hash` String(128)), migration `0003_event_code_salted_hash` (widen; deactivate non-scrypt rows), `tests/test_events.py` (QA-001 tests). Seeded code confirmed as `CAFE42`, the only seeded code. Contract unchanged; `backend/openapi.json` not re-exported (compared equal). ruff check, ruff format --check, `mypy app`: clean (`mypy .` still reports 2 pre-existing errors in `tests/conftest.py`); `uv run pytest -q` 93 passed; `alembic check` clean. Local `peers` DB: `alembic upgrade head` to 0003 and `python -m app.seed --reset` run (model_traces kept); `CAFE42` verifies against the stored row. The running server on :8000 was started without `--reload` and was not stopped; it needs a restart to load the new verifier. Runtime resolved: `crewai`. No model call.
- 2026-11-22 — persona: `backend-eng` — action: `*implement-endpoint` (update) — operator-approved fix batch for `security.md` SEC-001 (High), SEC-002, SEC-003 and `evals.md` EV-001, EV-002, EV-003 / OQ-E02 (option A). Files: `app/ai/controls.py` (atomic DB reservation with an advisory lock, worst-case cost, per-user in-flight guard, global in-flight cap, stale expiry, settle / release / finish / late settle, `free_connection`), `app/crews/runtime.py` (two-call bound in the request hook, bounded process queue, cancel-or-charge on timeout, `worst_case_cost`, `model_for`), `app/ai/suggestions.py` and `app/ai/profile_assistant.py` (use the reservation; neutralised user text), `app/ai/guardrails.py` (curated whole-term lists, cross-candidate W08 check, `neutralise`, `MANUAL_ONLY_TAGS`), `app/services/admin.py` (metrics leave out pending rows), `tests/conftest.py` (fake crew accepts `on_late`), `tests/test_guardrails.py`, `tests/test_spend_and_call_bounds.py` (new). **Prompts unchanged** (`agents.yaml`, `tasks.yaml` not edited). No migration (`pending` is a value of the existing `outcome` column); `alembic check` clean. API contract unchanged; `backend/openapi.json` compared equal, not re-exported. ruff check, ruff format --check, `mypy app`: clean. `uv run pytest -q`: 160 passed, on an isolated database (`befix_test`, dropped afterwards; `peers` and `peers_test` not touched). The security probes from the scratchpad were re-run against the fix: 15 concurrent from one user → 1 model call (was 15); burst of 8 at US$19.99 → 1 call (was 8); W08 probe → the cross-candidate case is now dropped. EV-002 reproduced offline before the fix (3 `/messages` calls with a fake transport) and verified after (2). Runtime resolved: `crewai` (env `AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml`). Model, effort, `max_tokens`, `max_iter`, retries: unchanged. **Model calls: 0. Spend: US$0.** Prompt Trace: not applicable (no prompt authored or changed). The server on :8000 runs without reload and needs a restart to load this change; it was not stopped. Nothing committed.
- 2026-11-22 — persona: `backend-eng` — action: `sync-docs` — operator approved in advance (task brief): this file updated for each fix, and §9 now points to `project-context/2.build/evals.md`. `security.md` and `evals.md` are not edited here; their owners (`@security.eng`, `@qa.eng`) re-verify. Define artifacts not edited. Spec drift for `@system.arch`: the SAD Control Register CR-010 wording ("per-user 10/h per action; global US$20 spend breaker") is still true but does not mention the reservation, the in-flight guard or the queue caps.
- 2026-11-23 — persona: `backend-eng` — action: `*implement-endpoint` (update) — operator-approved fix for `security.md` SEC-015 (Low) plus the optional SEC-002 punctuation hardening. Files: `app/ai/guardrails.py` (closed suffix lists for church, god, pray, religious, worship, islam, congregation, cancer, depress, pregnan, sick, `chronically ill`; `_flat` used by `_needles`, `_leaks`, `_leaks_other`, `_public_text`; empty needles dropped), `tests/test_guardrails.py` (30 new cases). **Prompts unchanged**; no migration; API contract unchanged. ruff check, ruff format --check, `mypy app`: clean. `uv run pytest -q`: 190 passed, on an isolated database (`sec015_test`, dropped afterwards; `peers` and `peers_test` not touched). EV-006 is in `backend/evals/` (`@qa.eng`), not in `backend/app`; not changed. Runtime resolved: `crewai` (env `AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml`). **Model calls: 0. Spend: US$0.** Prompt Trace: not applicable (no prompt authored or changed). The server on :8000 runs without reload and needs a restart to load this change; it was not stopped. Nothing committed.
- 2026-11-28 — persona: `backend-eng` — action: `*implement-endpoint` (update) — operator-approved fix for `security.md` SEC-011 (Info): new setting `API_DOCS_ENABLED` (default `false`) gates `/docs`, `/redoc` and `/openapi.json` (`app/settings.py`, `app/main.py`); `backend/.env.example` (commented entry); `tests/test_api_docs.py` (404 when disabled, 200 when enabled, default false). API contract unchanged; `scripts/export_openapi.py --check` passes. ruff check, ruff format --check, `mypy app`: clean. `uv run pytest -q`: 193 passed, on an isolated database (`sec011_test`, dropped afterwards; `peers` and `peers_test` not touched). Runtime resolved: `crewai`. **Model calls: 0. Spend: US$0.** The server on :8000 was not touched; local `/docs` now needs `API_DOCS_ENABLED=true` in `backend/.env` and a restart. Nothing committed.
- 2026-11-28 — persona: `backend-eng` — action: `sync-docs` — operator approved in advance: §9 now states the image sets `TRACE_LOG_DIR=/srv/logs` (ephemeral) and that `model_traces` is the durable record, and records SEC-011. `security.md` and `deploy.md` not edited (owners `@security.eng`, `@devops.eng`).
- 2026-11-28 — main session (fix by `frontend-eng`, root-caused from CI `live-smoke`) — `app/db/session.py`: `Db = Annotated[Session, Depends(get_db, scope="function")]` so the request's commit finishes **before** the response is sent. With FastAPI 0.163's default, the after-`yield` commit ran after the response, so a client's immediate follow-up GET could read pre-commit data (join chip missing; approved applicant still listed). Rule: write endpoints must commit before responding. pytest 193 passed.
- 2026-11-29 — persona: `backend-eng` — action: `*develop-be`, `*implement-endpoint`, `*document-backend` (PRD v1.3 slice 1, US-026 to US-030) — output: `backend/**`, `.github/workflows/ci.yml` (throwaway `JOURNAL_KEYS` for `live-smoke`), `backend/.env.example` (name only), this file — sources: `sad.md` (v1.3) sections, `ux.md` §10, US-026 to US-030, `prd.md` and `system-description.md` v1.3 — `pytest` 402 passed, `ruff check`, `ruff format --check` and `mypy` (strict) clean, `alembic check` no drift, `docker build` and image import OK — `cryptography` 50.0.2 becomes a direct dependency — keys: random per test run, none stored — no model call; Prompt Trace omitted: no model is involved — no push, deploy or production database access — local scratch database created and dropped; `peers_test` recreated by the tests; the local `peers` database was not migrated — runtime resolved: `crewai` (`aamad.config.yml`) — mode: greenfield. Run in the main session as the persona, because `*sync-docs` needs the operator; model: claude-opus-5-5.
- 2026-11-29 — persona: `backend-eng` — action: `sync-docs` — operator approved all 12 descriptive updates for PRD v1.3 slice 1 (journal, `JOURNAL_KEYS`, migration `0004`). Spec drift left for `@system.arch`: SAD CR-020 import list; SAD §5 reversibility of `0004`.
- 2026-11-29 — persona: `frontend-eng` — action: `sync-docs` (operator-approved) — *For the next personas* updated; slice numbers follow the new v1.3 order. The comment in migration `0004` still says slice 2 for AI prep (applied migration, not edited).
- 2026-11-30 — persona: `backend-eng` — action: `*develop-be`, `*document-backend` (catch-up log, operator-approved) — ruff, format and mypy clean; pytest 417 passed; migration checked on a scratch database, dropped. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`. No model calls.
- 2026-11-30 — persona: `backend-eng` — action: `*develop-be`, `*document-backend` (PRD v1.3 slice 2, ux.md §12.8 only) — `users.avatar`, migration `0006`, seed, `PersonCard.avatar`, `openapi.json`, `tests/test_avatars.py` — ruff, format and mypy clean; pytest 425 passed. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`. No model calls; Prompt Trace: not applicable.
- 2026-11-30 — personas: `backend-eng`, `frontend-eng` — action: `sync-docs` — operator approved all six items for slice 2 (migration `0006`, test count, `card-actions.tsx`, Discover opens on One at a time). Spec drift left for `@system.arch`: `sad.md` status line and `users.avatar`.
