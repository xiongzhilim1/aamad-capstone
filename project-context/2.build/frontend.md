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
| Relationship journal and End this connection: chapters, notes, open items, prep card, Past connections, reflection, export (§12) | `/connections`, `/connections/[id]` | US-026 to US-030 | Done (2026-11-29) |
| Circles: list with *All / My / Community / Faith-centred* filter; circle page; facilitator *Applicants* and *Settings* tabs; Private: matching viewer | `/circles`, `/circles/[id]` | US-011, US-016, US-017 | Done |
| Admin creates a circle: **New circle** on the Circles list (admin only), form with facilitator picker, validation, failures, discard (§9) | `/circles/new` | PRD FR-010, FR-011 (OQ-04 default) | Done (2026-11-21) |
| Events: list (coming up / past), event page with *Details · Going · After the event*, **I was there** sheet (code or claim), reconnection list | `/events`, `/events/[id]` | US-004, US-014, US-025 | Done |
| Host tools: own events and circles; event draft form (past dates allowed); submit / withdraw / cancel; *Attendance* (claims, registrants, joined by code, code Copy / Rotate / Turn off); co-hosts | `/host`, `/host/events/new`, `/host/events/[id]` | US-012, US-015, US-018, US-019, US-025 | Done |
| Admin: *Event queue* (table + detail panel), *Reports*, *Venues*, *Roles* (with Private: matching viewer), *Staff access log*, *Metrics* | `/admin` | US-013, US-020, US-022 | Done |
| UI tests and visual baselines (Playwright Test, mocked API) | `frontend/tests/` | — | see the latest Audit entry for counts |

## 2. API client and mock

- **Types**: `frontend/lib/api/schema.d.ts` is generated from `backend/openapi.json` with `npm run gen:api` (openapi-typescript). Nothing in it is edited by hand.
- **Client**: `frontend/lib/api/client.ts` has one function per operation, all 90 operations in `openapi.json`, built on `openapi-fetch` so request and response types are checked at compile time. Screens import `api` and never call `fetch`.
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

  `?mock_fail=N` makes the next N write requests return a 500 envelope (failed-save state). With it, `&mock_fail_status=403|404|422|network` picks the failure instead of the 500 (`network` rejects the fetch; 422 names the `name` field), and `&mock_fail_on=POST%20/circles` limits the failures to one operation, reads included (for example `GET /admin/users`). `?mock_reset` reseeds. The real 10-per-hour rate limit is also counted.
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
│   ├── cards.tsx             PersonCard, CircleCard, EventCard, ReasonLine; actions shared with the letter are in card-actions.tsx
│   ├── app-shell.tsx         tab bar, rail, role-tools group
│   ├── signed-in.tsx         session gate + vocabulary loader
│   └── profile-assistant.tsx Summarise → draft → edit → Save these / Discard, with manual fallback
├── lib/
│   ├── api/                  schema.d.ts (generated), client.ts, http.ts, types.ts, mock/
│   ├── app-context.tsx       session, toast, vocabulary
│   ├── use-query.ts          load / reload / write helpers that keep input on failure
│   └── format.ts, profile.ts, use-media.ts, use-now.ts
├── tests/                    ui.spec.ts (functional), states.spec.ts (failure and waiting states), create-circle.spec.ts (§9),
│                             visual.spec.ts + __screenshots__ (baselines)
└── playwright.config.ts      375 / 768 / 1280 projects; starts `next dev` when nothing is running
```

Everything below the sign-in gate renders in the browser (the data comes from the session-bound API), so each gated page sets `export const instant = false` to opt out of Next.js 16 instant-navigation validation. The build still prerenders the static shell.

## 4. Design implementation

- **Tokens**: Palette A only (`ux.md` OQ-UX01), as Tailwind v4 theme variables in `app/tokens.css`. Tailwind's default colours, type sizes, radii and breakpoints are cleared, so a view can use only the approved roles (`bg-accent`, `text-muted`, `rounded-card`, `text-lead`…). `<html data-palette="A">` is set for the one-line switch ux.md asks for; B and C are not built.
- **Accent rule**: the accent fill is used by `Button variant="primary"` only, one per view (Suggest on Discover, Register, Approve and publish, Save these…). Secondary actions use the ink outline. The focus ring is the accent colour everywhere.
- **Errors and states never rely on colour**: every banner has an icon with a text label and words; disabled Suggest always shows its reason in text.
- **Icons**: `lucide-react` (ISC licence), one line-icon set, always with a word beside it in navigation (ux.md J07).
- **Type**: system UI stack, sizes 13/15/17/20/26/34 px; no web-font request.
- **Responsive** (ux.md §6): phone: bottom tab bar, role tools under Profile, Discover filters in a "Filters (n)" sheet, Suggest is a full-width bar fixed above the tab bar, one column. Tablet: tab bar, filters in one compact bar above the results (§15), two columns. Laptop: left rail with the *Role tools* group, the same filter bar above the results, two columns, admin queue as a table with a detail panel.
- **State matrix** (ux.md §5), as built:

  | State | Where | Built behaviour |
  |-------|-------|-----------------|
  | Loading / Running | Discover after Suggest | Button reads "Finding people for you…"; info banner; "Still looking. This can take up to 15 seconds." after 5 s; skeletons; earlier results stay visible at full text contrast inside a dashed frame headed "Earlier results" (`aria-busy`; QA-004 fix 2026-11-22, was 80% opacity); filters stay usable; **Cancel** |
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
| UX-015 | Facilitator chip, "· Facilitator" labels, counts include facilitators (§8) | `ui.spec.ts` facilitator specs |
| UX-016 | 409 `facilitator_cannot_leave` → toast + reload (§8) | code reading |
| UX-017 | New circle only for the admin (outline, shield + word); `/circles/new` refuses non-admins without the form | `create-circle.spec.ts` UX-017 |
| UX-018 | Every field, API defaults, Topics max 6, label fields only while toggled, Settings help verbatim | `create-circle.spec.ts` UX-018 |
| UX-019 | Picker: client-side search over `GET /admin/users`, admin pinned "(you)", roles, keyboard, loading / error / no match | `create-circle.spec.ts` UX-019 |
| UX-020 | Consequence note for another person and for self | `create-circle.spec.ts` UX-020 |
| UX-021 | Field messages and focus; 422 / 404 on the field; 403 / network banners; input kept | `create-circle.spec.ts` UX-021 |
| UX-022 | Busy, single submit, toast, `router.replace`, tabs, Back to the list, facilitator's view | `create-circle.spec.ts` UX-022; `tests-live/live.spec.ts` |
| UX-023 | Cancel untouched leaves; with input asks, focus on Keep editing | `create-circle.spec.ts` UX-023 |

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

## 9. Admin creates a circle (ux.md scope addition, approved 2026-11-21)

Built exactly as ux.md §2 "Admin: create a circle", its Recovery-path bullet, §4 note, §5 rows, §6 bullets and UX-017 to UX-023. Uses the existing `POST /circles` (`api.createCircle`, body `CircleCreate`) and `GET /admin/users` (`api.listUsers`); no backend change.

- **Entry** (`app/(app)/circles/circles.tsx`): `LinkButton` (secondary) with the lucide `ShieldCheck` icon (the Admin rail icon) and "New circle", in the `PageHeader` action slot, rendered only when the session user has the `admin` role. `PageHeader` now lets its title block shrink from `md` when an action is present, so the button sits at the right on tablet and laptop and wraps under the lede on phones (ux.md §6). The same applies to the existing *New event* button on Events.
- **Page** (`app/(app)/circles/new/page.tsx`, `new-circle.tsx`): back link, header and lede, then the form in `max-w-3xl`. A non-admin gets a warning `Banner` "Only the admin can create circles." with *Back to Circles* and no form.
- **Form**: same controls and copy as Settings except the two select labels the spec changes; client checks for name, purpose and facilitator; first invalid field focused; `noValidate`. Labels are sent as null while their toggle is off.
- **Facilitator picker**: a `fieldset` with Field's label, help and message styling around a `Button` (a `<label for>` would rename the button to "Facilitator"), plus a `Sheet` with a pinned *Search by name* field (focused on open), a `role="status"` count ("n people match"), rows of ≥ 44 px buttons with name, stage and non-participant roles as base `Chip`s, skeleton rows, `ErrorBanner` with *Try again*, and `EmptyState` with *Clear search*. The list loads on first open and is kept; a 404 on create bumps a version so it reloads. Choosing focuses *Change facilitator*; Escape or Close keeps the previous choice. The consequence note is a `ConsequenceSummary`.
- **Submit and failures**: busy label "Creating circle…", Cancel and the picker disabled, a ref ignores a second submit. 422 field errors go to `name`, `purpose`, `tags`, `facilitator_id`, `faith_context_label`, `community_label` (by the first segment of `fields[].field`); the backend's "label needs its tag" 422 has no field name, so it is placed on the label field by its message; anything else unplaced shows `ErrorBanner`. 404 → Facilitator field "We couldn't find that person. Choose someone else."; 403 → error `Banner` "Only the admin can create circles. Nothing was saved." with *Back to Circles*; network / 5xx → "Couldn't create the circle. Nothing was saved, and your answers are still here." with *Try again* (re-submits); 401 → `useSession().refresh()`, after which the sign-in gate redirects. Focus moves to the first named field once the busy state clears.
- **Success**: toast "Circle created. Felix facilitates it." / "Circle created. You facilitate it.", then `router.replace('/circles/{id}')`. The circle list refetches when shown again (its effects re-run when Next.js reveals the kept route).
- **Discard**: Cancel or the back link with any input opens `ConfirmDialog` "Discard this circle?" / "Nothing has been saved yet." / *Discard* / *Keep editing*. `ConfirmDialog` gained an optional `cancelLabel` (default "Keep as it is"); its cancel button is first, so it takes the initial focus.
- **Fresh visits**: with `cacheComponents`, Next.js keeps a left route mounted but hidden (React Activity, `node_modules/next/dist/docs/01-app/02-guides/preserving-ui-state.md`). The page bumps a key in a `useLayoutEffect` cleanup, so the draft is dropped whenever the page is hidden (after create, discard or leaving by the nav).
- **Component changes** (no new component, variant or token): `TagPicker` gained optional `error` (Field's message style) and `disabled`; `ConfirmDialog` `cancelLabel`; `PageHeader` layout as above.
- **Mock** (`lib/api/mock/handlers.ts`, `fetch.ts`): `POST /circles` mirrors the backend order: admin guard 403 "Only the admin can do that."; `CircleCreate` rules (strip, name 1–80, purpose 1–400, labels 1–40, tags ≤ 6) as 422 with fields; unknown facilitator 404 "We couldn't find that person."; label without its tag 422 without fields; the facilitator becomes a member through `memberIds` and gains the `facilitator` role. New failure switches `mock_fail_status` and `mock_fail_on` (§2).
- **Tests**: `tests/create-circle.spec.ts` (18 tests × 3 viewports, keyboard pass at 1280 only); `test:ui` now runs it. `tests/visual.spec.ts` adds `circle-new` (full page) and `circle-new-picker` (viewport size). `tests-live/live.spec.ts` adds a last test: Ada creates a circle naming Felix (uniquely named `Live check circle <ms>`), Felix sees the chip, *Applicants* and *Settings*.
- **Live database side effect (2026-11-21)**: the live run created one circle, `Live check circle 1795271504788` (id `81c430df-7fc5-4942-909b-e78575dceb1c`, facilitator Felix). `python -m app.seed --reset` removes it. The run used `next dev -p 3200` in live mode, stopped afterwards; the operator's `next start` on :3000 was not touched, and `next build` was not run (it would have replaced that server's `.next`).
- **H-011 (operator decision 2026-11-21)**: on the circle page, an admin who manages the circle but is not a member, applicant or facilitator (`pending_applications != null && !i_am_facilitator && my_membership === "none"`) gets no Join / Ask to join; the action row shows the muted line "You manage this circle as the admin." Applicants and Settings are unchanged. The mock already sets `pending_applications` only for managers, as `circles.detail()` does, so no mock change. Tests: `ui.spec.ts` (Ada on Founders' Table; Ken still sees Ask to join), `create-circle.spec.ts` UX-022 (after creating for Felix). Circle cards unchanged.

## 10. Security response headers (SEC-005, operator-approved 2026-11-22)

`frontend/next.config.ts` `headers()` sets, on `/:path*` (every page and static asset Next.js serves):

| Header | Value |
|---|---|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' 'unsafe-inline'` (+ `'unsafe-eval'` in development only); `style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'` |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |

- **Why this CSP and not a nonce CSP**: the bundled guide (`node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`) says nonces need every page dynamically rendered and are incompatible with partial prerendering; this app uses `cacheComponents`. So the CSP is the guide's "Without Nonces" form: inline scripts and styles are allowed (Next.js injects inline bootstrap scripts), and everything else is same-origin. The app loads no third-party script, font, image or API (checked by grep), so `'self'` is enough. This blocks framing, plugins, `<base>` hijack, off-origin form posts and off-origin script/fetch; it does not stop an inline-script injection. React escapes user text and there is no `dangerouslySetInnerHTML` (security.md SEC-005), so the residual is low. A stricter CSP (nonces or the experimental SRI hashes) is deferred.
- **Not set here**: `upgrade-insecure-requests` and HSTS. Local `next dev` / `next start` are plain http; both belong to the HTTPS host (`@devops.eng`).
- **`/api/*` responses do not carry these headers.** Next.js returns the proxied FastAPI response with the backend's own headers (checked: `/api/healthz` via `next dev` has none of the five). They are JSON, not framable pages, so the clickjacking finding is closed; `nosniff` on API responses would need the backend middleware or the host (`@backend.eng` / `@devops.eng`). The rewrite itself is unchanged and still works (`/api/healthz` → 200 `{"status":"ok"}`).
- **Test**: `frontend/tests/security-headers.spec.ts` (in `test:ui`): the five headers on `/login`, `/discover`, `/favicon.ico`; `/api/healthz` reaches the backend (skipped when no backend is listening); signing in to the persona step logs no CSP violation.
- **Production check outstanding**: the production CSP (no `'unsafe-eval'`) was not exercised, because `next build` would replace the operator's running `.next` on :3000. Per the guide, React and Next.js do not use `eval` in production. Run `test:live` after the next `next build` to confirm.

## 11. Visual uplift (ux.md §9, approved 2026-11-29)

Visual-only: no API, data, route or permission change. Sections 4 and 6 above describe the earlier Palette A look; where they differ, this section is current.

- **Tokens** (`app/tokens.css`): Palette C, status-chip and cover colours, `card-lg` and `cover` radii, H1 30/38 px. Cover colours sit in `@theme static`, because Tailwind drops theme variables that only `var()` reads. The cream focus ring on the rail is `.on-forest` in `globals.css`.
- **Font**: Fraunces (Latin, weight axis, OFL) in `app/fonts/`, loaded with `next/font/local`; no build-time or run-time font request. Recorded in `NOTICES`.
- **New**: `components/cover.tsx` (`Cover`); `Hero`, `ActionCard`, `FactTile`, `SectionLabel`, `TimelineSkeleton` and `PosterSkeleton` in `components/ui.tsx`; `TimelineEventCard` in `components/cards.tsx`. `Tabs` has a `pill` look; `Chip` has good, wait and stop tones; `CircleCard` has `poster`.
- **Screens**: `/events` (timeline), `/events/[id]`, `/circles` (posters), `/circles/[id]`. The membership action row moved unchanged from About to the Membership card. Discover, Connections, Profile, Host and Admin get colours and type only; Discover circle cards use the cover tile.
- **Not built**: event categories (OQ-UX10), cancelled events in the list (OQ-UX11), Discover "One at a time", the journal.

| Criterion | Evidence |
|-----------|----------|
| UX-024 | `tests/uplift.spec.ts` (focus rings, 1280) and `tests/a11y.spec.ts` (all three widths). Control-edge contrast (3.42:1) is computed, not measured in the browser |
| UX-025, UX-032 | `uplift.spec.ts`, 11 routes × 3 widths, on the dev server and on a production build with the production CSP |
| UX-026 to UX-029 | `uplift.spec.ts`. Not exercised: the long-title part of UX-027, and the registered, cancelled, declined and unpublished states of UX-029 |
| UX-030, UX-031 | `uplift.spec.ts`, plus the existing circle tests in `ui.spec.ts`, unchanged |

## 12. Relationship journal and End this connection (ux.md §10, approved 2026-11-29)

PRD v1.3 slice 1, US-026 to US-030. No backend change, no model call, no AI wording. Screenshots: `project-context/2.build/screenshots/journal/`.

| File | What it holds |
|------|---------------|
| `components/journal.tsx` | `NoteEntry` and `Chapter` (the two new components of §10.9), the note box and the save-failure messages |
| `app/(app)/connections/[id]/journal.tsx`, `end-connection.tsx` | Prepare, Your notes, Open items; the end dialog |
| `app/(app)/connections/sections.tsx` | Past connections, Who you enjoy meeting, Export |
| `lib/use-unsaved-guard.tsx`, `lib/focus-after.ts`, `lib/reset-on-hide.tsx` | Leave prompt; focus after a change; the screens start over when hidden |
| `lib/api/mock/journal.ts` | The 13 operations in the mock |

**Decisions**

- **404 on save** is the §10.7 "no longer connected" state for a new note, an edit, an item and a tick; text stays. A 404 on *delete* counts as deleted, because the row is gone.
- **End dialog** reloads the journal when opened and reads `totals`. If the journal can't be loaded, the line has no numbers.
- **Prep card**: own-item questions are a section of their own, *From your open items*, before *Questions you could ask* (as in the prototype). It reloads when notes, items or a check-in change.
- **Device storage**: drafts live in component state; both text controls set `autocomplete="off"`. The mock keeps its world in `sessionStorage`, so it stores only deleted ids and ticks there; text typed in mock mode is lost on reload. `/connections` is kept mounted and hidden by the router, so an opened Past entry stayed in the document of other screens; `ResetOnHide` clears it.
- **Counting** is in characters after trimming, as on the server.
- **Blocked by me**: the chapter drops Prepare, Write a note and the nudge, which would lead to hidden notes.
- **Mock aids**: `?mock_journal=limits|unreadable`; `mock_fail_status` also takes `note_too_long`, `item_too_long`, `note_limit`, `item_limit`. The mock seed has journal rows and an ended Sam–Grace connection that the backend seed has not.

**Shared components changed**: `useDialog` ignores the close event that follows its own `close()`. Before this, *Block* and *Report* on every person card closed as soon as they opened (Block confirmed against the previous code; ux-review.md J-01). `ConfirmDialog` has `busyLabel` and cannot be dismissed while busy; `Button` takes a `ref`; `QueueSection` and `PageHeader` take a heading id.

| Criterion | Evidence (`tests/journal.spec.ts`, 375 / 768 / 1280) |
|-----------|------|
| UX-033 to UX-043, UX-045, UX-046 | one or more tests named after each |
| UX-044 | keyboard pass in `journal.spec.ts`; 13 new axe states in `a11y.spec.ts`, plus the two existing Connections ones |
| §10.7 states | conflict (3), unreadable, unavailable, loading, limits |

Fifteen deliberate faults were tried; 14 were caught at first. The other (no reset when hidden) was missed, a test was added, and it is now caught.

**Not followed, or not specified in §10**

1. §10.2 "First check-in: you met": the API could not support it; closed by the catch-up log (§13).
2. §10.2 "a section with nothing in it is left out" against "(both unchanged)" for *Needs your reply* and *Waiting on them*: kept unchanged, with their empty lines, so *Needs your reply* is always first. Reflection and export always show, because they have empty wording.
3. §10.7 "Retry": a failed load uses the shared `ErrorBanner` ("Try again"), as elsewhere (H-013). Saves, deletes, ending and export say *Retry*.
4. UX-046: browser Back is not guarded, as for create circle. Leaving with an unsaved *item* asks "Leave without saving this item?"; the line "Your text isn't saved anywhere." is mine. The rail's *Sign out* asks too.
5. Wording not in §10, written here: delete and item failures, "Item added.", "Item saved.", "Item deleted.", "Note deleted.", "This item can't be opened.", "Keep note", "Keep notes", "Delete all", "Connected today", the export intro and its success toast.
6. Same-day notes add the time to the heading, so two actions don't share a name.
7. In the end dialog, the line about catch-up dates and ratings shows even with none, as written in §10.5.

## 13. Catch-up log (ux.md §11, approved 2026-11-29, built 2026-11-30)

`app/(app)/connections/[id]/catch-ups.tsx` replaces the two fixed forms: one button, a form with a date and an optional rating, and the reader's own entries. The unsaved prompt moved up to the person page, so one prompt covers notes, items and catch-ups. The chapter shows "Last catch-up: 15 Nov"; the reflection has three figures. The mock mirrors the refusals and sends only the reader's entries.

| Criterion | Evidence (`tests/catch-ups.spec.ts`, 375 / 768 / 1280) |
|-----------|------|
| UX-047 to UX-052 | one or more tests each; `a11y.spec.ts` has `catch-up-form` and `catch-up-saved` |

Eight deliberate faults: seven caught at once, the eighth (a second accent button) after its test was tightened. A live walk-through passed on a scratch database: log, same-date refusal, delete, reload, and Lily seeing none of Sam's.

**Not specified in §11, chosen here**: "Catch-up deleted.", "Keep catch-up", the link text "Write a note", and "Your answers aren't saved anywhere." in the leave prompt. The limit message comes from the server only.

## 14. Discover "One at a time" (ux.md §12, approved and built 2026-11-30)

- `app/(app)/discover/one-at-a-time.tsx`: the deck (order, position, Not now in memory only), the view, the rows and the end card. `discover.tsx` keeps filters, Suggest and data for both views.
- `components/intro-card.tsx` (the letter), `components/avatar.tsx`, `lib/letter.ts` (the sentences), `lib/avatars.ts` (the gallery). `components/card-actions.tsx` holds the actions and menus of `PersonCard` and `CircleCard`, moved out of `cards.tsx`, so the list and the letter share one rule.
- `public/avatars/*.webp`: 15 files, 192 px, about 70 KB in all, made by `scripts/make-avatars.mjs` (crops, no metadata). The originals are ignored by git.
- A request sent or a circle joined in one view shows in the other.

| Criterion | Evidence (`tests/discover-one.spec.ts`, 375 / 768 / 1280) |
|-----------|------|
| UX-053 to UX-060, UX-063 | one or more tests each |
| UX-061 | layout test, plus `a11y.spec.ts`: the existing Discover states in the new view and 6 new ones |
| UX-062 | the existing list tests, unchanged after one press on *List*; `discover-list-*` in `a11y.spec.ts` |

**Found by the tests and fixed**: withdrawing in the list and switching at once left the letter on "Requested"; the state now lives in one place.

Nine deliberate faults: seven caught at once, the other two (a blocked person kept, the dialog guard removed) after their tests were tightened.

**§12 not followed, or read in one of two ways**

1. §12.3 "one or two plain sentences": up to four short ones, in two paragraphs, because every list field must appear.
2. UX-060 "focus lands on the card's H2 each time": true for every move and after an action, but switching views keeps focus on the tab (§12.6 "a tab list with the existing keys").
3. §12.3 "only when public and as labels": faith context and circle labels are chips, not sentences.
4. UX-054 and filters: suggested people ignore the filters, as they do in the list today. Changing a filter drops the suggestions from the front, as in the list.
5. §12.2 and UX-053 differ on the events list; it loads once with the page, so switching asks for nothing at all.
6. "2 of 9" leaves out cards set aside; "See everyone (9)" counts them. With all set aside, *Start again* is not shown.
7. §12.5 does not cover both kinds hidden by *Show*: the list's existing "Nothing to show with these choices" is used. With no filters and no people but some events, "No one is listed yet" shows and the events follow.
8. Suggestions that arrive while a dialog is open do not move the card, so a half-written report is kept.
9. Leaving Discover also closes the rows and goes back to One at a time; filters, suggestions and the place in the cards stay, as Next.js keeps the screen. Switching closes the rows too.
10. §12.8: avatars show in the letter and the chips only. List cards, Connections and event lists keep the letter badge (UX-062, "Discover shows …").

**QA-007 fixed (2026-12-01): the card's links prefetch on intent only**

- `components/intent-link.tsx` (`IntentLink`): `prefetch={false}` until the pointer moves over the link, it gets keyboard focus (`:focus-visible`), or it is touched; then the normal prefetch. It starts again with each card, because the card is keyed by its entry.
- It listens to `mousemove` with a distance, not `mouseenter`: a link that appears under a still pointer can get enter and over events, and some browsers may send a `mousemove` of zero distance.
- Used for every link of the letter: the circle's name, *Open circle*, *Open connection*, *Reply in Connections*, *See event* (through `LinkButton`). `PersonActions` and `CircleActions` take the link as an optional `link` prop; only the letter passes it, so the list cards and every other list keep the plain link and its prefetch.
- Evidence (`tests-live/live.spec.ts`, production build): "no request at all" is a plain test; hover on a person's, circle's and event's link, keyboard focus and touch each prefetch; nothing while the pointer is still, prefetch once it moves; the list still prefetches.
- Deliberate faults, all caught: always prefetch; never; `mouseenter`; `mouseover`; no distance check (by a dispatched zero-distance event, as Chromium sends none itself); no focus; no touch; `IntentLink` as the default in the lists; plain links in the letter's actions.
- Limits: a prefetch on intent still names the card to the frontend host (SEC-021 narrows to cards the person turned to; `@security.eng` to re-rate). Chromium only; Safari, Firefox and real touch devices not run. A link turned to before leaving Discover may prefetch again on coming back to that same card, as Next.js keeps the screen.

**QA-011 fixed (2026-12-01): pictures have a cache lifetime**

- `next.config.ts`: `/avatars/:path*` is sent with `Cache-Control: public, max-age=86400` besides the five security headers. Before it was `max-age=0`, so WebKit asked again for a person's picture when their card appeared after a full load.
- Evidence (`tests-live/live.spec.ts`, production build): the header and three of the security headers on a picture, and no such lifetime on `/discover`. In WebKit 2388, a reload and then *Not now* through every card: 6 picture requests without the header, 0 with it (three runs). The WebKit test is opt-in (`LIVE_WEBKIT=1`; on plain http the backend needs `COOKIE_SECURE=false`), so CI skips it.
- Limits: the deployed host's header is checked only by running `test:live` there; Playwright's WebKit stands in for Safari. A page left open for more than a day may ask again. A picture replaced under the same name can show the old one for a day, so give a new picture a new number.

**QA-012 and QA-013 fixed (2026-12-01): found by CI's wider font**

- UX-060: the letter's action row, title link and menu button, and the end card's buttons, now have the scroll margin that *Next* and *Not now* had (`ACTIONS`, `CLEAR_OF_BARS` in `intro-card.tsx`). List cards are unchanged.
- UX-061: *Previous / Not now / Next* wrap. At 320 px *Next* goes to a second line, also with the Mac font, where *Not now* used to break in two; nothing changes at 375 px and up.
- Tests: both run with the system font and a wide one (Verdana / DejaVu Sans), so a Mac sees what CI sees; "covered" now checks the control's top, middle and bottom. Both wide-font phone tests failed before the fix.

## 15. Discover filters in one compact row (ux.md §13, approved 2026-12-02)

- `app/(app)/discover/filters.tsx`: `FilterBar` (tablets and laptops) and `FilterButton` (phones), built from the same parts, replace `FilterControls`. `discover.tsx` drops the laptop side panel and the tablet card; the results take the full width.
- **Bar**: Stage chips, Area, Meeting, Show (People, Circles), **More filters (n)** and **Clear all filters** when one is on. *More filters* opens the existing `Sheet` with Interests, Challenges and *Faith-centred circles only*; *n* counts those. The bar is a region named "Filters" with a hidden heading.
- **Phone**: the *Filters (n)* button as before; the sheet opens on Stage, Area, Meeting and Show, with the rest under a closed **More** disclosure (open when one of them is on). The page itself is unchanged on phones: the phone baselines still match.
- Labels are now "Area" and "Meeting" (were "Meet-up area" and "Meeting preference"), as §13 asks; the profile form keeps its longer labels.

| Criterion | Evidence (`tests/filters.spec.ts`, 375 / 768 / 1280, new in `test:ui`) |
|-----------|------|
| UX-064 | bar height, card name on the first screen, nothing past the bar's edge with a wide font; phone sheet order and More closed |
| UX-065 | every filter set from the bar or a sheet, counts on *More filters (n)* and *Filters (n)*, Clear all |
| UX-066 | Tab order through the bar; sheet keeps focus off the page, Escape closes, focus returns |
| UX-067 | 320 px with a wide font, sheet included; `a11y.spec.ts` new state `discover-filters-sheet` |
| UX-068 | filters work with suggestions unavailable, in both views |

**Deviations from §13**

1. **Height (UX-064)**: with *Show* in the bar (operator), the bar is two lines at 1280 (about 110 px, §13 says 72) and three at 768 (about 150 px, §13 says 120). The tests hold it to 120 and 160. Tablets went from about 450 px to 150; the card's name is on the first screen at 768 × 1024 and 1280 × 800.
2. **"Traps focus" (UX-066)**: the sheet is a native modal `dialog`, as every sheet in the app: the page behind is inert, and Tab past the last control goes to the browser, not the page. No custom trap was added.

**QA-014 and QA-015 fixed (2026-12-03)**: the phone sheet's *More* opens only when the sheet opens with one of its filters on, and after that only the person opens or closes it; *Clear all filters* moves focus to the first Stage chip before it goes away. Tests: `filters.spec.ts` QA-014 and QA-015, each failing with its fix undone.

Deliberate faults: *More filters* count leaving out the faith toggle, no Clear all in the bar, phone sheet with More first and open: caught. A bar that does not wrap was not caught by these tests (its controls shrink instead of overflowing); `test:visual` would show it.

## 16. Landing page (ux.md §14, approved 2026-12-07)

- `app/page.tsx` renders `app/_landing/landing.tsx` instead of redirecting to `/discover`. The page reads the session the root layout already loads and replaces itself with `/discover` once it says someone is signed in; while the session is loading or failed, the landing page shows.
- **Content** is fixed copy in `app/_landing/people.ts`: the nine listed seeded people (name, gallery avatar, stage label, public summary, two public interests for the *Why* line). The two covers are the app's generated `Cover`, using the live seed ids of Founders' Table and Founders' Coffee Morning so they match the app, with their initials hidden because the tile names them.
- **Style**: `app/_landing/landing.css`, plain CSS scoped to `.landing`. The colours are new tokens in `app/tokens.css` (`night`, `night-2`, `night-card`, `ember`, `ember-2`, `on-ember`, `ochre`, `cream`, `dim`), used only by this page. Focus ring: 2 px cream with a night halo.
- **Motion**: the wall's columns loop with CSS animations (34 to 62 s). *Pause motion* (`aria-pressed`) pauses them and is kept in `sessionStorage` for the visit; with `prefers-reduced-motion` the wall has no animation and the button reads *Motion off*, disabled. Paused or reduced, preview cards swap in place instead of flying.
- **Preview**: *Not now* and *Ask to connect* move to the next card and put the §14.2 message in a `role="status"` region; nothing is called.

| Criterion | Evidence (`tests/landing.spec.ts`, 375 / 768 / 1280, new in `test:ui`) |
|-----------|------|
| UX-069 | signed out: one `h1`, Sign in and both Step inside links go to `/login`, demo label; signed in: `/` ends on `/discover` |
| UX-070 | `tests-live/live.spec.ts`: a signed-out visit, with both preview buttons used, makes exactly one API call, `GET /api/session` |
| UX-071 | `people.ts` equals the mock seed's listed people (name, avatar, stage, summary); no unlisted name and no "fractional", "transition", "walk", "going" or "members" on the page |
| UX-072 | both buttons: exact messages, next card, wrap-around after the last; with motion on the card flies |
| UX-073 | Pause motion pauses the wall and survives a reload; reduced motion: no animation, *Motion off* disabled; no flight in either case (watched in the page) |
| UX-074 | Tab order Skip, Sign in, Step inside, Pause motion, Not now, Ask to connect, Step inside, each with an outline; `a11y.spec.ts` new state `landing` |
| UX-075 | Step inside in the first 375 × 812 screen; no sideways scroll at 320 with a wide font |

Deliberate faults: an unlisted person in `people.ts`, a "fractional" line, Pause motion that does nothing, cards that fly while paused, and a landing page that also fetches `/vocabulary` (UX-070, live): all caught. The flight check first retried until the flight had ended and missed it; it now watches the page while clicking.

**Baseline (operator-approved 2026-12-07)**: `visual: landing` at 375, 768 and 1280, full page, with reduced motion so the wall holds still. Looking at the first captures found two faults, fixed before they became the baseline: on phones the avatar cluster covered the *One at a time* tile's text, and the two cover tiles were too light behind their grey text (the covers now sit under a night gradient).

**Not done**: real Safari and phones, and screen readers, not tried.

## Sources

- `project-context/1.define/ux.md` (approved 2026-11-15; admin create-circle addition approved 2026-11-21, commit 59df221), `prototypes/discover.html`
- `backend/app/services/circles.py` (`create`, `_check_faith`, `_check_community`), `backend/app/api/schemas/circles.py` (`CircleCreate`), `backend/app/api/deps.py` (`get_admin`), `backend/app/api/errors.py` (validation envelope)
- `project-context/1.define/sad.md` §3, §6, Control Register (CR-006, CR-009, CR-015, CR-016, CR-017)
- `project-context/1.define/prd.md` (v1.2), `user-stories/US-001` to `US-025`
- `project-context/2.build/setup.md`, `backend.md` §2 (API contract), `backend/openapi.json`, `backend/app/seed.py`, `backend/app/domain/vocab.py`, `backend/app/services/discovery.py`, `backend/app/ai/controls.py`
- `.claude/skills/product-design/` (SKILL, reference, states, accessibility), `.claude/skills/visual-regression/SKILL.md`
- `project-context/2.build/security.md` SEC-005; Next.js bundled docs `02-guides/content-security-policy.md`, `05-config/01-next-config-js/headers.md`
- Next.js 16.4.6 bundled docs (`node_modules/next/dist/docs/`): single-page applications, `useParams`/`useSearchParams` with Cache Components, `instant` segment config

## Assumptions

- **Routes**: ux.md allows renaming the SAD's provisional routes. Host tools live at `/host` and `/host/events/...` instead of `/events/new`; there is **no `/directory` page**, because ux.md's navigation has no Directory tab and Discover with no filters is the directory. `api.getDirectory` exists for completeness.
- **Discover filter labels**: interests and challenges sit behind *More filters* (§15; 31 tags would otherwise push results below the fold); the circle faith filter is a "Faith-centred circles only" toggle that says people are never filtered by faith.
- **Mock seed difference**: Tom has `onboarding_completed: false` in the mock so the onboarding entry can be shown; the backend seed marks everyone onboarded.
- **Mock AI text**: suggestion reasons and assistant drafts come from simple rules that cite only fields on both profiles and drop sentences mentioning faith, health or family. They show the UI states; they are not a sample of model output.
- **Co-host picker** uses the persona list, because there is no user search endpoint for organisers. This is demo-only.
- **Report actions** (OQ-10) are absent: the *Reports* tab is read-only and says so.
- **Not built**: palettes B and C; a separate Directory page. Facilitator-created circles and changing a facilitator stay parked (ux.md OQ-UX08, OQ-UX09).
- **Create circle copy**: the picker's load error uses the shared `ErrorBanner` ("We couldn't load people.") and every retry is labelled *Try again*, as elsewhere in the app, where ux.md writes "Couldn't load people" and "Retry" (`ux-review.md` H-013). The Applicants tab shows no "(0)" because `Tabs` hides zero counts (H-012).
- **Mock 422**: the forced 422 (`mock_fail_status=422`) always names the `name` field; it exists to show field placement, not a real rule.
- New dependencies (exact versions): `openapi-fetch` 0.17.0, `lucide-react` 1.73.0; dev: `openapi-typescript` 7.13.0, `@playwright/test` 1.65.1 (Chromium headless shell installed locally, not committed).

## Open Questions

- **For `@ux.designer`** (component inventory, not patched in ux.md): built pieces that are not in the approved list: a **Toast** (polite live region for confirmations), a **Sheet** (bottom sheet on phones, centred dialog wider; used for Filters, I was there, report, matching fields), **Toggle** (checkbox with help text), **Card**, **Field**. They reuse approved tokens. **Accepted by the operator 2026-11-19**; ux.md §4 is not patched here, so `@ux.designer` should add them to the inventory at the next revision.
- ~~**For `@ux.designer`**: on phones the rate-limit reason shows twice.~~ Resolved by the operator 2026-11-17: the banner is hidden below `md`; the line under the Suggest bar stays. This narrows ux.md §6 ("always persistent") on phones only. ux.md is not patched; `@ux.designer` should fold it in at the next revision.
- ~~**For `@integration.eng`**~~ Resolved 2026-11-21 (`integration.md` §3.2: the 500 shape matches; the draft endpoint returns 404): set `NEXT_PUBLIC_API_MODE=live` and `BACKEND_URL`; confirm the 500-envelope shape for unhandled errors matches what the mock returns (`code: "internal_error"`); confirm `GET /me/profile/draft` returns 404 when there is no draft (the assistant treats any error as "no draft").
- ~~**For `@devops.eng`**: CI runs lint, tsc and build only.~~ Resolved 2026-11-23: the Playwright jobs (`test:ui`, `test:a11y`, `test:visual`, `test:live`) are in `.github/workflows/ci.yml`.
- **For `@ux.designer`** (spec drift, ux.md not patched): the circle page (ux.md §2 item 4, US-011/US-016/US-017) now has a "You facilitate this circle" chip in place of join/leave for facilitators, and a "· Facilitator" label on facilitator entries in the member list (operator decision 2026-11-21, §8). Fold into ux.md at the next revision.
- **For the operator** (`*update-visual-baselines`): the committed `circles-*` and `discover-*` baselines (phone, tablet, laptop) still show the old circle member counts (2 / 1 / 0; now 3 / 2 / 1). They pass because the change is under `maxDiffPixelRatio` 0.01. Not updated: refreshing them needs operator approval.
- **Not automated**: the 409 `facilitator_cannot_leave` recovery path needs a stale page (the admin naming a facilitator after load), which the mock cannot produce mid-session; it was checked by reading the code only.
- ~~**For the operator / `@ux.designer`** (`ux-review.md` H-011): admin sees *Ask to join* on a circle they manage.~~ Resolved 2026-11-21 (§9, H-011). **For `@ux.designer`**: ux.md has no admin-not-member state on the circle page; fold in the muted line. **For the operator**: circle cards in lists still offer Join to the admin (no manage signal on `CircleCard`).
- ~~**For the operator**: look at the six new `circle-new-*` / `circle-new-picker-*` baselines.~~ Accepted 2026-11-21.
- **For `@devops.eng`**: `npm run test:ui` now also runs `tests/create-circle.spec.ts`.
- **For `@devops.eng`** (2026-11-22): frontend checks are `npm run lint`, `npx tsc --noEmit`, `npm run test:ui`, `npm run test:visual` and `npm run test:a11y` (axe accessibility scan, `tests/a11y.spec.ts`, fails on serious/critical; known-defects allowlist now empty). The CI Playwright job should include `test:a11y`.
- **For `@qa.eng`**: QA-004 is fixed in the frontend (see Audit 2026-11-22); `qa.md` QA-004 status is yours to update.
- ux.md OQ-UX04 is kept at its default: Discover does not run suggestions on the first visit.
- **For `@security.eng`** (2026-11-22): SEC-005 is fixed in the frontend for pages and assets (§10): `X-Frame-Options: DENY`, CSP with `frame-ancestors 'none'` (no-nonce form; `'unsafe-inline'` kept, see §10), `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`. Residuals: `/api/*` responses carry only the backend's headers; production CSP not yet run in a browser. `security.md` status is yours to update.
- **For `@devops.eng`**: set HSTS (and optionally `upgrade-insecure-requests`) at the HTTPS host; consider `nosniff` on `/api/*` at the host. After the next `next build`, run `test:live` once to confirm the production CSP blocks nothing.

- **For `@qa.eng`**: `npm run lint` on this machine reports 440 errors, all in the untracked `frontend/.next-prototype/` build folder; a clean checkout has none. Left in place.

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
- 2026-11-21 — persona: `frontend-eng` — action: `*develop-fe` + `*review-ui` + `*document-frontend` (admin create-circle flow, ux.md UX-017 to UX-023, operator-approved 2026-11-21) — files: `frontend/app/(app)/circles/new/page.tsx`, `frontend/app/(app)/circles/new/new-circle.tsx` (new), `frontend/app/(app)/circles/circles.tsx`, `frontend/components/ui.tsx`, `frontend/lib/api/mock/handlers.ts`, `frontend/lib/api/mock/fetch.ts`, `frontend/package.json` (`test:ui`), `frontend/tests/create-circle.spec.ts` (new), `frontend/tests/visual.spec.ts`, `frontend/tests/__screenshots__/visual.spec.ts/circle-new-*.png` (6 new), `frontend/tests-live/live.spec.ts`, `project-context/2.build/frontend.md`, `project-context/2.build/ux-review.md`. No backend change; no model calls. Checks: `npm run lint` passed; `npx tsc --noEmit` passed; `npm run test:ui` 122 passed / 4 skipped; `npm run test:visual` 33 passed (6 new baselines written with `--update-snapshots=missing`, no existing snapshot changed); live: the new live test passed against the backend on :8000 via `next dev -p 3200` (one circle created, §9). Runtime resolved: `crewai` (`AAMAD_TARGET_RUNTIME=crewai`, matches `aamad.config.yml`; UI is runtime-neutral).
- 2026-11-21 — persona: `frontend-eng` — action: `sync-docs` (operator pre-approved doc updates for this change) — Doc sync: no updates outside this artifact. Checked `setup.md` (§1 tree and §5 `test:ui` / `test:visual` / `test:live` commands still true), `integration.md` (§3.1 is a dated record of the 13-test live run; still true as history, so not edited; the suite now has a 14th test, listed in §9 here for `@integration.eng` to add at their next run), `backend.md` (endpoint rationale table and "circle creation is admin-only" still true) and the root `README.md` (framework README, no app facts); `frontend/README.md`, `deploy.md` and `user-guide.md` do not exist. Spec drift: none; ux-review.md H-011 is an open question, not drift.
- 2026-11-21 — persona: `frontend-eng` — action: `*develop-fe` + `*review-ui` + `*document-frontend` (H-011, operator decision 2026-11-21) — files: `frontend/app/(app)/circles/[id]/circle.tsx`, `frontend/tests/ui.spec.ts`, `frontend/tests/create-circle.spec.ts`, `project-context/2.build/ux-review.md`, this file — results: lint and tsc clean; `test:ui` 128 passed / 4 skipped; `test:visual` 33 passed, no snapshot changed — no model calls; no commit; `next build` not run and :3000 untouched. Doc sync: no descriptive doc outside these artifacts states the admin's join behaviour (checked `setup.md`, `integration.md`, `user-guide.md` absence of circle-page admin copy by grep).
- 2026-11-22 — persona: `frontend-eng` — action: `*develop-fe` + `*review-ui` + `*document-frontend` (QA-004, WCAG 1.4.3, operator-approved 2026-11-22) — files: `frontend/app/(app)/discover/discover.tsx` (earlier results no longer at `opacity-80`; full-opacity cards inside a dashed `border-line-strong` frame with the "Earlier results" heading and `aria-busy`), `frontend/tests/a11y.spec.ts` (QA-004 removed from `KNOWN`), `project-context/2.build/ux-review.md`, `project-context/2.build/setup.md`, this file — results: `npm run lint` passed; `npx tsc --noEmit` passed; `npm run test:ui` 128 passed / 4 skipped; `npm run test:visual` 33 passed, no snapshot changed (no baseline covers the running state); `npm run test:a11y` 144 passed, `discover-slow` 0 violations at 375/768/1280 — no model calls; no commit; `next build` not run; :3000 and :8000 untouched (tests used `next dev` on :3100). Runtime resolved: `crewai` (UI is runtime-neutral).
- 2026-11-22 — persona: `frontend-eng` — action: `sync-docs` (operator-approved 2026-11-22) — `setup.md` §5 and this file's check list now include `npm run test:a11y`. Not edited: `qa.md` (owned by `@qa.eng`; QA-004 status to update there). Spec drift: none; ux.md §5 copy ("earlier results … stay visible") unchanged.
- 2026-11-22 — persona: `frontend-eng` — action: SEC-005 fix (operator-approved 2026-11-22; `*develop-fe`, `*document-frontend`) — files: `frontend/next.config.ts` (`headers()`), `frontend/tests/security-headers.spec.ts` (new), `frontend/package.json` (`test:ui` includes it), this file — results: `npm run lint` passed; `npx tsc --noEmit` passed; `npm run test:ui` 143 passed / 4 skipped (pre-existing keyboard-only skips); `npm run test:visual` 33 passed, no snapshot changed; `npm run test:a11y` 144 passed — no model calls; no commit; `next build` not run; :3000 and :8000 untouched (tests used `next dev` on :3100; Playwright output in the session scratchpad because another agent was running Playwright in the same folder). Runtime resolved: `crewai` (UI is runtime-neutral).
- 2026-11-22 — persona: `frontend-eng` — action: `sync-docs` (check only, nothing applied) — proposed for operator approval: `setup.md` §1 tree line for `next.config.ts` could add "security headers (SEC-005)". `integration.md` proxy row is still true. Not edited: `security.md` (owned by `@security.eng`). Spec drift: none.
- 2026-11-28 — operator-approved `sync-docs` from `devops-eng`: the CI open question marked resolved (Playwright jobs in `ci.yml`).
- 2026-11-28 — persona: `frontend-eng` — action: live-smoke flake "circles: ask to join, the facilitator approves an applicant" (operator-approved, urgent) — root cause was in the backend, not the UI. `backend/app/db/session.py` `get_db` committed after `yield`, and FastAPI 0.163's default dependency scope (`"request"`) runs that code after the response is sent. So the browser got `200` for `POST /circles/{id}/join` (or `.../approve`), sent its follow-up `GET` straight away, and on a slow CI runner read the state from before the commit. That matches CI run 46088606109 (backend log: POST join 200, then GET circle 200, chip never shown) and run 46089476274 (Ken still listed after Approve). `useQuery`, `Applicants.decide()` and hidden route copies were checked and are not involved. Fix (one line, in backend scope, made here because the operator asked for the root cause to be fixed): `Db = Annotated[Session, Depends(get_db, scope="function")]`, so the commit finishes before the response is sent. No frontend code changed. Evidence: a probe app on uvicorn showed the response coming back about 2 ms before a 500 ms post-yield step with the default scope, and after it with `scope="function"`. With every commit delayed 300 ms (scratch `sitecustomize`) on a production `next build` + `next start` (:3002, backend :8002, DB `peers_flaky`, no model key), the old code failed this test 3 out of 3 times at line 195, like CI; the fixed code passed this test 6 out of 6 times with the delay, and the full live suite (16 tests) 5 out of 5 times at normal speed, reseeding between runs (all under `caffeinate`; earlier runs that hit host sleep stalls are not counted). Backend `pytest` 193 passed (`peers_flaky_test`). `npm run lint` and `npx tsc --noEmit` passed. In mock mode in a scratch copy on :3150: `test:ui` 143 passed / 4 skipped, `test:visual` 33 passed with no snapshot changed, `test:a11y` 144 passed. No model calls; no commit; `frontend/.next` and :3000/:8000 untouched; scratch DBs dropped and servers stopped afterwards. Runtime resolved: `crewai`. Doc sync: `backend.md` may need a line on the commit-before-response scope (owner `@backend.eng`; proposed, not edited).
- 2026-11-29 — persona: `frontend-eng` — action: `*develop-fe` (visual uplift, ux.md §9, operator-approved 2026-11-29) — branch `visual-uplift`, worktree `.claude/worktrees/visual-uplift` — results: lint and `tsc` clean; `next build` passed; mock suites 340 passed / 6 skipped (keyboard and rail tests run at 1280 only); `test:visual` 32 of 33 differ from the Palette A baselines as intended and wait for operator approval. `test:live` not run. No backend change. Run in the main session as the persona; model: claude-opus-5-5; runtime: `crewai`.
- 2026-11-29 — persona: `frontend-eng` — action: `sync-docs` (operator-approved) — setup.md (palette name) and user-guide.md (registration path); spec drift: none.
- 2026-11-29 — persona: `backend-eng` — action: `sync-docs` — operator approved all 12 descriptive updates for PRD v1.3 slice 1 (journal, `JOURNAL_KEYS`, migration `0004`).
- 2026-11-29 — persona: `frontend-eng` — action: `*develop-fe` + `*review-ui` + `*document-frontend` (PRD v1.3 slice 1, ux.md §10, operator-approved 2026-11-29) — branch `slice-1-journal` — results: eslint clean outside `.next-prototype/`; `tsc` and `next build` passed; `test:ui` 340 passed / 11 skipped; `journal.spec.ts` alone, rerun after a last mock change, 148 passed / 2 skipped (rail tests run at 1280 only), plus a Report test added last, 3 passed; `test:a11y` 183 passed, 0 serious or critical; `test:visual` 30 passed, **3 failed** (`connections-*`, intended, baselines not updated); `test:live` 16 passed on a scratch database, production build and CSP. A throwaway live journal walk-through (write, edit, prep, export, end, real 404 while writing, Past connections) passed; scratch database dropped, not committed. No model calls. Run in the main session as the persona; model: claude-opus-5-5; runtime: `crewai`.
- 2026-11-29 — persona: `frontend-eng` — actions: `*update-visual-baselines`, `sync-docs` (both operator-approved) — `connections-*` regenerated (3), rerun 33 passed; `backend.md` and `user-guide.md` updated. Spec drift open: ux.md §10.2 "you met".
- 2026-11-30 — persona: `frontend-eng` — action: `*develop-fe` + `*review-ui` + `*document-frontend` (catch-up log) — eslint (outside `.next-prototype/`), tsc and a live-mode `next build` passed; `test:ui` 370 passed / 11 skipped; `test:a11y` 189 passed, 0 serious or critical; `test:visual` 32 passed, **1 failed** (`connections-phone`, intended, not updated); `test:live` 16 passed. The keyboard test was tightened after those runs and rerun (3 passed). Model: claude-opus-5-5; runtime: `crewai`; no model calls.
- 2026-11-30 — persona: `frontend-eng` — actions: `*update-visual-baselines` (3 `connections-*`), `sync-docs` (4 items) — operator-approved; `test:visual` rerun 33 passed.
- 2026-11-30 — persona: `frontend-eng` — action: `*develop-fe` + `*review-ui` + `*document-frontend` (PRD v1.3 slice 2, ux.md §12) — eslint (outside `.next-prototype/`), tsc and a live-mode `next build` passed; `test:ui` 469 passed / 11 skipped; `test:a11y` 228 passed (76 states × 3 widths), 0 serious or critical; `test:live` 20 passed on a scratch database, dropped, no model key; `test:visual` 24 passed, **15 failed** (9 `discover-*` list baselines changed by the new switch; 6 `discover-one*` have no baseline yet), run with `--update-snapshots=none`, none written. Model: claude-opus-5-5; runtime: `crewai`; no model calls.
- 2026-11-30 — persona: `frontend-eng` — one test added and one tightened after the runs above, test files only (6 passed). `sync-docs`: proposal given to the operator, waiting; nothing applied.
- 2026-11-30 — personas: `backend-eng`, `frontend-eng` — action: `sync-docs` — operator approved all six items for slice 2 (migration `0006`, test count, `card-actions.tsx`, Discover opens on One at a time). Spec drift left for `@system.arch`: `sad.md` status line and `users.avatar`.
- 2026-11-30 — persona: `frontend-eng` — action: `*update-visual-baselines` (operator-approved) — 9 `discover*` regenerated, 6 `discover-one*` first baselines; `test:visual` rerun 39 passed. Spec drift closed by `@system.arch`.
- 2026-12-01 — persona: `frontend-eng` — action: `*develop-fe` (QA-007, operator-requested) — tsc and eslint (`components`, `tests-live`) clean; production live-mode `next build` passed; `test:live` 28 passed twice and read-only 14 passed / 14 skipped, on a scratch database (migrated, seeded, dropped; `peers` not touched), no model key, 0 model calls; `test:ui` 500 passed / 13 skipped (QA-008 to QA-010 still expected failures); `test:visual` 39 passed, run with `--update-snapshots=none`; `test:a11y` 227 passed and 1 failed on the first run (`host-new-event` tablet, sign-in timed out, before the page under test), rerun 228 passed. `test:ui`, `test:a11y` and `test:visual` ran before the last edit, which only lets two live tests skip in read-only mode. `sync-docs`: proposal given to the operator, waiting; nothing applied. Model: claude-opus-5-5; runtime: `crewai`.
- 2026-12-01 — persona: `frontend-eng` — action: `sync-docs` (operator-approved, QA-007) — `integration.md` §3.5 live test count. Spec drift: none.
- 2026-12-01 — persona: `frontend-eng` — action: `*develop-fe` (QA-011, operator-requested) — tsc and eslint (`next.config.ts`, `tests-live`) clean; production live-mode `next build` passed; `test:live` 29 passed / 1 skipped (WebKit) twice, WebKit test passed three times on its own, on a scratch database (migrated, seeded, dropped; `peers` not touched), no model key, 0 model calls; `test:ui` 500 passed / 13 skipped (QA-008 to QA-010 still expected failures). `test:a11y` and `test:visual` not run (not asked; no markup or style changed). `sync-docs`: proposal given to the operator, waiting; nothing applied. Model: claude-opus-5-5; runtime: `crewai`.
- 2026-12-01 — persona: `frontend-eng` — action: `sync-docs` (operator-approved, QA-011) — `integration.md` §3.5 live test count. Spec drift: none.
- 2026-12-01 — persona: `frontend-eng` — action: `*develop-fe` (QA-012, QA-013, operator-approved) — tsc and eslint clean; `test:ui` 504 passed / 15 skipped; `test:a11y` 228 passed; `test:visual` 39 passed, run with `--update-snapshots=none`; `test:live` with `LIVE_WEBKIT=1` 30 passed on a production build and a scratch database (dropped; `peers` not touched), no model key, 0 model calls. Doc sync: no updates. Model: claude-opus-5-5; runtime: `crewai`.
- 2026-12-02 — persona: `frontend-eng` — action: `*develop-fe` (ux.md §13, operator-approved 2026-12-02) — branch `discover-filters-compact` — eslint and tsc clean; `test:ui` 519 passed / 21 skipped, then after a last 16 px margin fix `filters`, `discover-one` and `ui` specs 201 passed / 12 skipped and the Discover a11y states 63 passed; `test:a11y` 231 passed; `test:live` 29 passed / 1 skipped (WebKit, opt-in) on a production build and a scratch database (dropped; `peers` not touched), no model key, 0 model calls; `test:visual` 29 passed, **10 failed** (`discover*` at 768 and 1280, intended), run with `--update-snapshots=none`, none written. Doc sync: no updates outside this file. Model: claude-opus-5-5; runtime: `crewai`.
- 2026-12-02 — persona: `frontend-eng` — action: `*update-visual-baselines` (operator-approved) — 10 `discover*` at 768 and 1280 regenerated for §15; `test:visual` rerun 39 passed.
- 2026-12-03 — persona: `frontend-eng` — action: `*develop-fe` (QA-014, QA-015, operator-requested) — eslint and tsc clean; `test:ui` 523 passed / 23 skipped; `test:visual` 39 passed; `test:a11y` 231 passed (a first run overnight timed out while the Mac slept; rerun with the dev server started first and 2 workers). `test:live` not rerun: no request or API path changed. Doc sync: no updates. Model: claude-opus-5-5; runtime: `crewai`.
- 2026-12-04 — persona: `frontend-eng` — action: `*update-visual-baselines` (operator-approved) — `discover-one-everyone` now scrolls to the top before its full-page capture (the sticky rail was drawn at the scroll position, which differed on CI's Mac); phone and laptop baselines regenerated, tablet unchanged; `test:visual` 39 passed twice.
- 2026-12-07 — persona: `frontend-eng` — action: `*develop-fe` (ux.md §14, landing page, operator-approved) — §16; eslint and tsc clean; `test:ui` 548 passed / 25 skipped; `test:a11y` 234 passed; `test:visual` 39 passed (no landing baseline yet); `test:live` on a production build (scratch database `peers_landing_scratch`, dropped afterwards; no model key) 30 passed / 1 skipped (opt-in WebKit); five deliberate faults caught. Branch `landing-page`; runtime resolved: `crewai`; model: claude-opus-5-5.
- 2026-12-07 — persona: `frontend-eng` — action: `*update-visual-baselines` (operator-approved) and `sync-docs` (operator-approved: `user-guide.md` sign-in step, `integration.md` §3.5 live count) — new `landing` baselines at three sizes, stable over two repeats; tile layout and cover contrast fixed first; `landing.spec.ts` and `a11y: landing` rerun, 28 passed / 2 skipped.
