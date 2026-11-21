# Frontend — Peers & Circles (capstone MVP)

Frontend built by `@frontend.eng` (`*develop-fe`, `*style-ui`, `*review-ui`, `*document-frontend`) following the product-design skill in Implement mode. It implements every screen in `ux.md` §2 against a **mocked, typed API client**. The real backend is wired and verified in live mode; see `integration.md`. The rendered review is in `ux-review.md`.

## 1. What was built

| Area | Routes | Stories | Status |
|------|--------|---------|--------|
| App shell: Palette A tokens, bottom tab bar (< 1024 px) / left rail (≥ 1024 px), separate *Role tools* group, "Demo · synthetic data" marker on every screen | all | US-001, NFR-009 | Done |
| Sign-in: demo access code, then persona picker | `/login` | US-001 | Done |
| Discover: filters, **Suggest for me**, AI and filter cards, every AI state in ux.md §5 | `/discover` | US-005, US-006, US-007, US-010 | Done |
| Onboarding: 4 steps, step indicator, skip on 2–3, assistant on 3, "Not listed" preselected on 4 | `/onboarding/[step]` | US-023, US-024 | Done |
| Profile: listing consent, full profile form with per-field visibility, profile assistant, account | `/me/profile` | US-002, US-003, US-024 | Done |
| Connections: *Needs your reply* · *Waiting on them* · *Connected* · *Blocked*; connection page with contact sharing and follow-up reports | `/connections`, `/connections/[id]` | US-007 to US-010, US-021 | Done |
| Circles: list with *All / My / Community / Faith-centred* filter; circle page; facilitator *Applicants* and *Settings* tabs; Private: matching viewer | `/circles`, `/circles/[id]` | US-011, US-016, US-017 | Done |
| Events: list (coming up / past), event page with *Details · Going · After the event*, **I was there** sheet (code or claim), reconnection list | `/events`, `/events/[id]` | US-004, US-014, US-025 | Done |
| Host tools: own events and circles; event draft form (past dates allowed); submit / withdraw / cancel; *Attendance* (claims, registrants, joined by code, code Copy / Rotate / Turn off); co-hosts | `/host`, `/host/events/new`, `/host/events/[id]` | US-012, US-015, US-018, US-019, US-025 | Done |
| Admin: *Event queue* (table + detail panel), *Reports*, *Venues*, *Roles* (with Private: matching viewer), *Staff access log*, *Metrics* | `/admin` | US-013, US-020, US-022 | Done |
| UI tests and visual baselines (Playwright Test, mocked API) | `frontend/tests/` | — | 97 checks pass (70 UI + 27 visual), 2 skipped |

## 2. API client and mock

- **Types**: `frontend/lib/api/schema.d.ts` is generated from `backend/openapi.json` with `npm run gen:api` (openapi-typescript). Nothing in it is edited by hand.
- **Client**: `frontend/lib/api/client.ts` has one function per operation, all 75 operations on the 61 paths, built on `openapi-fetch` so request and response types are checked at compile time. Screens import `api` and never call `fetch`.
- **Transport** (`lib/api/http.ts`): base URL `/api` (the rewrite in `next.config.ts` strips it), `credentials: "same-origin"`, no token anywhere: the session is the server-set HttpOnly cookie. Every non-2xx response becomes one `ApiError` built from the envelope `{"error": {code, message, fallback, trace_id, fields?, retry_at?}}`. Field errors (`fields`) are shown next to the named input; a 404 shows the not-found panel.
- **Mock** (`lib/api/mock/`): while `NEXT_PUBLIC_API_MODE` is unset or `mock`, the client's `fetch` is replaced by an in-browser handler. Its handler table is typed `{ [operation]: handler }` over the generated paths, so **the build fails if an operation in `openapi.json` has no mock or a mock returns the wrong shape**. It mirrors the backend's rules closely enough for the UI states to be real: unlisted and blocked people never appear; Private: matching fields are stripped from other people's cards; filters match public fields only (the same rules as `services/discovery.py`); unpublished events are 404; the reconnection list needs confirmed attendance; check-in codes expire and lock after 5 wrong tries; contact details appear only when both sides share; a circle's facilitators are its members (§8). State lives in `sessionStorage`, like a server session. Seed data copies `backend/app/seed.py` (13 personas, 3 circles, 4 events, 2 venues). The mock access code is `demo`.
- **AI fallbacks**: `POST /suggestions` and `POST /me/profile/draft` always return 200 with `status: "ok" | "draft" | "fallback"`, as the contract says. The mock produces each one; a reviewer picks it with a URL parameter:

  | `?mock_ai=` | Suggestions | Profile assistant |
  |-------------|-------------|-------------------|
  | `ok` (default) | `ok` after ~2.4 s | `draft` after ~1.6 s |
  | `slow` | `ok` after 9 s (shows the 5 s "Still looking" note) | `draft` after 8 s |
  | `partial` | `ok` with half the items (guardrail drops; no count shown) | — |
  | `ai_unavailable`, `ai_budget_exhausted` | `fallback` at once | `fallback` |
  | `ai_timeout` | `fallback` after 4 s | `fallback` |
  | `rate_limited` | `fallback` with `retry_at` 40 min ahead | `fallback` with `retry_at` |
  | `no_candidates` | `fallback` | — |

  `?mock_fail=N` makes the next N write requests return a 500 envelope (failed-save state). `?mock_reset` reseeds. The real 10-per-hour rate limit is also counted.
- **Tag pickers** always render `GET /vocabulary` (labels and limits). No tag list is hard-coded in a screen; the only copy of the lists is in the mock's stand-in for that endpoint.
- **Sign-in** is two steps: `POST /session/demo-access`, then `GET /session/personas` and `POST /session/persona`. `GET /session` decides where a visitor lands (login, onboarding when `onboarding_completed` is false, or Discover).

## 3. Structure

```
frontend/
├── app/
│   ├── layout.tsx            root: demo marker, skip link, session + toast providers
│   ├── tokens.css            Palette A and the type, radius and breakpoint scales (Tailwind v4 @theme)
│   ├── globals.css           base styles, accent focus ring, reduced motion
│   ├── login/                two-step sign-in
│   ├── (setup)/onboarding/   4-step onboarding (no tab bar)
│   └── (app)/                AppShell routes: discover, connections, circles, events, me/profile, host, admin
├── components/
│   ├── ui.tsx                approved inventory: Button, Chip/FilterChip, Banner, ConsequenceSummary, StepIndicator,
│   │                         QueueSection, Tabs, Field/inputs, Toggle, TagPicker, VisibilityToggle, Sheet, ConfirmDialog, EmptyState, Skeleton
│   ├── cards.tsx             PersonCard, CircleCard, EventCard, ReasonLine
│   ├── app-shell.tsx         tab bar, rail, role-tools group
│   ├── signed-in.tsx         session gate + vocabulary loader
│   └── profile-assistant.tsx Summarise → draft → edit → Save these / Discard, with manual fallback
├── lib/
│   ├── api/                  schema.d.ts (generated), client.ts, http.ts, types.ts, mock/
│   ├── app-context.tsx       session, toast, vocabulary
│   ├── use-query.ts          load / reload / write helpers that keep input on failure
│   └── format.ts, profile.ts, use-media.ts, use-now.ts
├── tests/                    ui.spec.ts (functional), states.spec.ts (failure and waiting states), visual.spec.ts + __screenshots__ (baselines)
└── playwright.config.ts      375 / 768 / 1280 projects; starts `next dev` when nothing is running
```

Everything below the sign-in gate renders in the browser (the data comes from the session-bound API), so each gated page sets `export const instant = false` to opt out of Next.js 16 instant-navigation validation. The build still prerenders the static shell.

## 4. Design implementation

- **Tokens**: Palette A only (`ux.md` OQ-UX01), as Tailwind v4 theme variables in `app/tokens.css`. Tailwind's default colours, type sizes, radii and breakpoints are cleared, so a view can use only the approved roles (`bg-accent`, `text-muted`, `rounded-card`, `text-lead`…). `<html data-palette="A">` is set for the one-line switch ux.md asks for; B and C are not built.
- **Accent rule**: the accent fill is used by `Button variant="primary"` only, one per view (Suggest on Discover, Register, Approve and publish, Save these…). Secondary actions use the ink outline. The focus ring is the accent colour everywhere.
- **Errors and states never rely on colour**: every banner has an icon with a text label and words; disabled Suggest always shows its reason in text.
- **Icons**: `lucide-react` (ISC licence), one line-icon set, always with a word beside it in navigation (ux.md J07).
- **Type**: system UI stack, sizes 13/15/17/20/26/34 px; no web-font request.
- **Responsive** (ux.md §6): phone: bottom tab bar, role tools under Profile, Discover filters in a "Filters (n)" sheet, Suggest is a full-width bar fixed above the tab bar, one column. Tablet: tab bar, filters in a card above the results, two columns. Laptop: left rail with the *Role tools* group, filters in a sticky left panel, two to three columns, admin queue as a table with a detail panel.
- **State matrix** (ux.md §5), as built:

  | State | Where | Built behaviour |
  |-------|-------|-----------------|
  | Loading / Running | Discover after Suggest | Button reads "Finding people for you…"; info banner; "Still looking. This can take up to 15 seconds." after 5 s; skeletons; earlier results stay visible under "Earlier results"; filters stay usable; **Cancel** |
  | Empty | Discover, no matches | "No one matches all these filters yet", count of active filters, *Clear all filters* |
  | Empty | Discover, no tags | "Add a few interests so suggestions can find good matches" with a link to the profile assistant |
  | Populated | Discover | AI cards: azure left edge, "Suggested by AI · why:", reason, shared-field chips; filter cards: "From your filters" |
  | Unavailable | Suggest | Disabled with visible reason ("Suggestions are unavailable right now. Filters still work." / "…Try again at 14:20. Filters still work.") plus a banner (the rate-limit banner is hidden on phones, H-007); rate limit lifts itself at `retry_at` |
  | Failed | Suggest timeout or error | "Suggestions didn't work this time." with the filter results and retry |
  | Partial | Suggest | Shows what remains, no count |
  | Cancelled | Suggest, Summarise | Returns to the previous view unchanged ("Cancelled. Nothing changed." to screen readers) |
  | Approval-required | Profile assistant | "Draft, not saved yet", every tag editable, *Save these* / *Discard* |
  | Failed | Profile assistant | Manual tag pickers open with the saved values; the user's text stays in the box |
  | Validation | Profile, onboarding, event form, assistant text | Field-level message naming the limit ("Keep it under 1,500 characters: 1,612 now."); input kept |
  | Error | Any save | Banner "We couldn't …" with the server message, field list, a reference (trace id) and Try again; input kept |
  | Permission / Waiting / declined / code errors | Event *After the event* | Exactly the ux.md copy, no attendee names until confirmed |
  | Not found | Unpublished event, foreign connection | "We couldn't find that page", no hint it exists |

- **Proposed vs executed** (MN-003, MN-013): no suggestion is worded as sent; confirmations name what happened ("Request sent to Mei. They'll see it in Needs your reply."), and *Withdraw* / *Undo* sit where the action was.

## 5. Community circles (newer than ux.md)

`circles.community_tagged` and `community_label` were added to the backend on 2026-11-17 after ux.md was approved. The frontend:

- shows the label on every circle card and circle page as an outline chip, "Community: Filipino", next to the faith label pattern ("Faith-centred: Christian");
- offers **Community circles** as a filter on the Circles page (`GET /circles?community_tagged=true`), with one sentence explaining they are for people who share a background, are found by browsing only, and are never used in suggestions;
- lets the facilitator or admin turn the tag and label on in circle *Settings*.

It is **not** a Discover filter, because `GET /discover` has no community parameter. Community circles still appear in Discover filter results like any other circle (same as the backend). Nothing about origin is asked on a profile.

## 6. Traceability to ux.md acceptance criteria

| ID | How it is met | Checked by |
|----|---------------|-----------|
| UX-001 | 4 steps, indicator 1/4–4/4, *Skip for now* on 2 and 3, step 4 opens on *Not listed* with a consequence summary; finishing never sends consent | `ui.spec.ts` UX-001; review |
| UX-002 | "Draft, not saved yet"; every tag editable; a Public / Private: matching toggle on each field, with help text naming the admin and the facilitators of the person's circles and that views are logged | `ui.spec.ts` UX-002 |
| UX-003 | Filters live outside the AI call and keep working in every Suggest state | `ui.spec.ts` UX-003 |
| UX-004 | AI cards labelled with reason and cited fields; filter cards "From your filters" | `ui.spec.ts` UX-004 |
| UX-005 | Cards render only what `PersonCard` carries; the mock strips Private: matching and contacts like the API | `ui.spec.ts` UX-005 |
| UX-006 | Toast text exactly as specified; card switches to "Requested · Withdraw" | `ui.spec.ts` UX-010 path |
| UX-007 | "You: sharing · Lily: not yet" plus the consequence summary | `ui.spec.ts` UX-007 |
| UX-008 | *After the event* explains why the list is hidden | review |
| UX-009 | Queue table + detail, optional reason on reject, decision shown afterwards | `ui.spec.ts` UX-009 |
| UX-010 | Keyboard-only pass of filter → Suggest → Ask to connect; accent focus ring | `ui.spec.ts` UX-010 |
| UX-011 | Token contrast computed; target sizes measured | `ux-review.md` M-003, M-004 |
| UX-012 | Marker in the root layout | sweep of 26 states × 3 viewports |
| UX-013 | *I was there* for a never-registered persona; code or claim; no names while pending | `ui.spec.ts` UX-013 |
| UX-014 | Claims, Joined by code, code Copy / Rotate / Turn off | `ui.spec.ts` UX-014 |

## 7. Runtime constraints visible in the UI

- **No streaming** (SAD §1): suggestions arrive in one response, so the UI shows a running state and a 5-second reassurance instead of progressive results.
- **Cancel is client-side only**: per backend.md §9 a client disconnect does not cancel the model call, so *Cancel* stops waiting and the server still writes the trace and counts the call against the hourly limit. The UI does not claim otherwise.
- **Event codes are shown once** (`PUT /events/{id}/checkin-code`); the attendance view only says a code is active, so the host is told to rotate if they lose it.

## 8. Facilitators are members of their circle (operator decision 2026-11-21)

The operator, signed in as Felix, saw *Ask to join* on his own circle. Decision: **a facilitator is a member of every circle they facilitate.** The API side is `backend.md` §5 (`policy.viewer_membership`, `policy.member_ids`); `schema.d.ts` was regenerated by `@backend.eng`. Frontend changes:

- **Circle page** (`app/(app)/circles/[id]/circle.tsx`): when `i_am_facilitator`, the action row shows one chip, "You facilitate this circle" (`Chip tone="base"`), instead of Join / Ask to join / Withdraw / Leave. There is no Leave button for a facilitator. If a stale page still sends `DELETE /circles/{id}/membership` and gets 409 `facilitator_cannot_leave`, the page reloads the circle (so the chip appears) and toasts the server message; no error banner.
- **Member list**: `members` is now `CircleMember[]`. A facilitator entry renders as an outline chip "Felix · Facilitator" and is never a button, so the Private: matching viewer is not offered for it (the API returns 404 for facilitators: they hold no membership row and facilitation widens no staff access, MD-022). Other members stay buttons for a facilitator and plain chips for everyone else.
- **Circle card** (`components/cards.tsx`): the `status === "none" && i_am_facilitator` branch is gone (unreachable now that `my_membership` is `member`); a facilitator's card shows "You facilitate this" and *Open circle*, as before for member-facilitators.
- **Mock** (`lib/api/mock/handlers.ts`): mirrors the backend. `membership()` is the viewer membership (facilitator → `member`); `ownMembership()` is the row-based status used for staff scope (a facilitator's legacy applicant row reads `none`). `member_count` and `members` use the union of member rows and facilitators, each once, with `is_facilitator`; `members` is sorted by name and drops blocked people for non-managers, as live does. Join by a facilitator is a no-op returning `member`; leave returns 409 `facilitator_cannot_leave`; facilitators are excluded from applications, `pending_applications`, approve and decline (404). The seed is unchanged (`DB_VERSION` stays 3), so Founders' Table now counts 3 (Sam, Mei, Felix), Faith & Work 2, Filipino Founders 1.
- **Tests** (`tests/ui.spec.ts`, "Facilitators are members of their circle"): Felix's circle page (chip, no join/leave buttons, 3 members, facilitator label not a button, Sam opens the viewer, Applicants count 1); Felix's circle card; Mei sees the facilitator label and keeps Leave. `tests-live/live.spec.ts` asserts no member count or facilitator join state, so it is unchanged.

## Sources

- `project-context/1.define/ux.md` (approved 2026-11-15), `prototypes/discover.html`
- `project-context/1.define/sad.md` §3, §6, Control Register (CR-006, CR-009, CR-015, CR-016, CR-017)
- `project-context/1.define/prd.md` (v1.2), `user-stories/US-001` to `US-025`
- `project-context/2.build/setup.md`, `backend.md` §2 (API contract), `backend/openapi.json`, `backend/app/seed.py`, `backend/app/domain/vocab.py`, `backend/app/services/discovery.py`, `backend/app/ai/controls.py`
- `.claude/skills/product-design/` (SKILL, reference, states, accessibility), `.claude/skills/visual-regression/SKILL.md`
- Next.js 16.4.6 bundled docs (`node_modules/next/dist/docs/`): single-page applications, `useParams`/`useSearchParams` with Cache Components, `instant` segment config

## Assumptions

- **Routes**: ux.md allows renaming the SAD's provisional routes. Host tools live at `/host` and `/host/events/...` instead of `/events/new`; there is **no `/directory` page**, because ux.md's navigation has no Directory tab and Discover with no filters is the directory. `api.getDirectory` exists for completeness.
- **Discover filter labels**: "Interests and challenges" is a collapsible group (31 tags would otherwise push results below the fold); the circle faith filter is a "Faith-centred circles only" toggle that says people are never filtered by faith.
- **Mock seed difference**: Tom has `onboarding_completed: false` in the mock so the onboarding entry can be shown; the backend seed marks everyone onboarded.
- **Mock AI text**: suggestion reasons and assistant drafts come from simple rules that cite only fields on both profiles and drop sentences mentioning faith, health or family. They show the UI states; they are not a sample of model output.
- **Co-host picker** uses the persona list, because there is no user search endpoint for organisers. This is demo-only.
- **Report actions** (OQ-10) are absent: the *Reports* tab is read-only and says so.
- **Not built**: palettes B and C; a separate Directory page; admin circle creation UI (`POST /circles` is in the client only).
- New dependencies (exact versions): `openapi-fetch` 0.17.0, `lucide-react` 1.73.0; dev: `openapi-typescript` 7.13.0, `@playwright/test` 1.65.1 (Chromium headless shell installed locally, not committed).

## Open Questions

- **For `@ux.designer`** (component inventory, not patched in ux.md): built pieces that are not in the approved list: a **Toast** (polite live region for confirmations), a **Sheet** (bottom sheet on phones, centred dialog wider; used for Filters, I was there, report, matching fields), **Toggle** (checkbox with help text), **Card**, **Field**. They reuse approved tokens. **Accepted by the operator 2026-11-19**; ux.md §4 is not patched here, so `@ux.designer` should add them to the inventory at the next revision.
- ~~**For `@ux.designer`**: on phones the rate-limit reason shows twice.~~ Resolved by the operator 2026-11-17: the banner is hidden below `md`; the line under the Suggest bar stays. This narrows ux.md §6 ("always persistent") on phones only. ux.md is not patched; `@ux.designer` should fold it in at the next revision.
- ~~**For `@integration.eng`**~~ Resolved 2026-11-21 (`integration.md` §3.2: the 500 shape matches; the draft endpoint returns 404): set `NEXT_PUBLIC_API_MODE=live` and `BACKEND_URL`; confirm the 500-envelope shape for unhandled errors matches what the mock returns (`code: "internal_error"`); confirm `GET /me/profile/draft` returns 404 when there is no draft (the assistant treats any error as "no draft").
- **For `@devops.eng`**: CI runs lint, tsc and build only. The Playwright job (`npm run test:ui`, `npm run test:visual`, `npx playwright install --with-deps chromium`) is left for `*configure-cicd`.
- **For `@ux.designer`** (spec drift, ux.md not patched): the circle page (ux.md §2 item 4, US-011/US-016/US-017) now has a "You facilitate this circle" chip in place of join/leave for facilitators, and a "· Facilitator" label on facilitator entries in the member list (operator decision 2026-11-21, §8). Fold into ux.md at the next revision.
- **For the operator** (`*update-visual-baselines`): the committed `circles-*` and `discover-*` baselines (phone, tablet, laptop) still show the old circle member counts (2 / 1 / 0; now 3 / 2 / 1). They pass because the change is under `maxDiffPixelRatio` 0.01. Not updated: refreshing them needs operator approval.
- **Not automated**: the 409 `facilitator_cannot_leave` recovery path needs a stale page (the admin naming a facilitator after load), which the mock cannot produce mid-session; it was checked by reading the code only.
- ux.md OQ-UX04 is kept at its default: Discover does not run suggestions on the first visit.

## Audit

- 2026-11-17T11:50Z — persona: `frontend-eng` — action: `*develop-fe` (with `*style-ui`, `*document-frontend`) — output: `frontend/app/**`, `frontend/components/**`, `frontend/lib/**`, `frontend/tests/**`, `frontend/playwright.config.ts`, `frontend/next.config.ts` (`devIndicators: false`), `frontend/package.json`, `frontend/.env.example` (`NEXT_PUBLIC_API_MODE`), `project-context/2.build/frontend.md` — runtime resolved: `crewai` (`aamad.config.yml`; UI is runtime-neutral) — `project.mode`: greenfield — design-system mode: `create`, Palette A.
- No model calls were made: every AI response in this epic is mocked. No backend endpoint was called; the backend was not started.
- Checks at the end of this turn: `npm run lint` passed; `next typegen` + `tsc --noEmit` passed; `next build` passed (18 routes); Playwright Test 64 passed, 2 skipped (keyboard pass runs at 1280 only).
- Prompt Trace: not applicable (no prompts authored or run by the frontend).
- 2026-11-17 — persona: `frontend-eng` — action: `sync-docs` — operator approved all six descriptive updates; applied to `project-context/2.build/setup.md` (§1, §3, §4, §5, §8). No new spec drift.
- 2026-11-17 — persona: `frontend-eng` — action: H-007 fix — `components/ui.tsx` (Banner accepts `className`), `app/(app)/discover/discover.tsx` (rate-limit banner `max-md:hidden`), `tests/ui.spec.ts` (per-viewport assertion). Lint, tsc, Playwright 64 passed / 2 skipped. `sync-docs`: no descriptive doc states the old behaviour; nothing to propose. Spec drift reported above (ux.md §6, phones).
- 2026-11-19 — persona: `frontend-eng` — action: Harden (failure states) — added `frontend/tests/states.spec.ts`; `test:ui` now runs it too. No app change. Playwright 88 passed / 2 skipped. `sync-docs`: setup.md §5 command still accurate; nothing to propose.
- 2026-11-21 — operator-approved `sync-docs` from `integration-eng`: intro line and the `@integration.eng` open question updated. Source: `integration.md`, `frontend/tests-live/live.spec.ts`.
- 2026-11-21 — persona: `frontend-eng` — action: operator-approved change "facilitators are members" (`*develop-fe`, `*review-ui`, `*document-frontend`) — files: `frontend/lib/api/mock/handlers.ts`, `frontend/app/(app)/circles/[id]/circle.tsx`, `frontend/components/cards.tsx`, `frontend/tests/ui.spec.ts`, `project-context/2.build/frontend.md`, `project-context/2.build/ux-review.md`. No backend code changed; no model calls; no backend endpoint called. Checks: `npm run lint` passed; `npx tsc --noEmit` passed (was failing at handlers.ts:150); `npm run test:ui` 70 passed / 2 skipped; `npm run test:visual` 27 passed, no snapshot written. Runtime resolved: `crewai` (UI is runtime-neutral).
- 2026-11-21 — persona: `frontend-eng` — action: `sync-docs` — Doc sync: no updates outside this artifact. Checked `setup.md`, `integration.md` (§ live row 9 still true), `backend.md` (already describes the rule) and the root `README.md` (framework README, no app facts); `user-guide.md` and `deploy.md` do not exist. Spec drift (ux.md circle page) reported under Open Questions.
