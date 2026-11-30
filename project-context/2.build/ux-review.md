# UX Review — Peers & Circles (capstone MVP)

## Context & Instructions
Rendered-interface review of the greenfield MVP surfaces in `ux.md`, by `@frontend.eng` (`*review-ui`, product-design Review mode). Everything was rendered in Chromium and inspected as screenshots; nothing here is claimed from source reading alone. The API is the typed mock (`frontend.md` §2), so this reviews the UI, not the integration. An LLM self-review is not the sole acceptance decision: the operator's look at the baselines is still owed (§3b).

## Input Requirements

**UX specification**: `project-context/1.define/ux.md` (approved 2026-11-15; admin create-circle addition approved 2026-11-21)
**PRD / stories**: `project-context/1.define/prd.md` (v1.2), `user-stories/US-001` to `US-025`
**frontend.md**: `project-context/2.build/frontend.md`
**Renderer**: Playwright 1.65.1, Chromium headless shell 159 (`next dev` on :3100, mocked API)
**Viewports inspected**: 375 × 812, 768 × 1024, 1280 × 800

## Review — Generate All Sections Below

### 1. Scope

- **Routes and states exercised** (26 states × 3 viewports in the sweep; 13 functional specs; 9 visual specs):
  `/login` (access code); `/discover` (populated, AI populated, loading after 5 s, AI unavailable, rate-limited, empty filters); `/onboarding/1`, `/onboarding/3` (assistant draft from text that mentions church), `/onboarding/4`; `/me/profile`; `/connections`; `/connections/[id]` (Sam ↔ Lily, one side sharing); `/circles` (all, community); `/circles/[id]` as facilitator (Applicants); `/events`; `/events/[id]` as confirmed + opted-in (Mei), unregistered (Ken), I was there sheet, claim pending; unpublished event (not found); `/host`; `/host/events/[id]` Attendance (+ rotate code); `/admin` queue, approve, Roles → Private: matching viewer → Staff access log, Metrics.
- **Added 2026-11-19** (`tests/states.spec.ts`, all three viewports): Suggest slow → Cancel, `partial`, `ai_timeout`, `no_candidates`; profile assistant `ai_unavailable` fallback, `rate_limited`, slow → Cancel, failed save then retry.
- **Added 2026-11-21** (operator decision: facilitators are members): `/circles/[id]` as Felix (facilitator) and as Mei (member), `/circles` as Felix, `/discover` as Mei; rendered at 375 × 812 and 1280 × 800 (plus 768 in the specs).
- **Added 2026-11-21** (admin create-circle flow, ux.md §2 "Admin: create a circle", UX-017 to UX-023; `tests/create-circle.spec.ts`, all three viewports): `/circles` as Ada, Mei, Olivia, Felix; `/circles/new` as Ada (empty, validation, picker populated / loading / error / no match, Felix chosen, self chosen, faith toggle on, 403, 404, 422, network, busy, discard dialog) and as non-admins (refusal); the created circle as Ada and as Felix. Rendered by hand at 375 × 812, 768 × 1024 and 1280 × 800 and inspected. One live run (real backend, Postgres) of the create step.
- **Not tested**: code entry wrong / expired / locked messages; declined claim; event draft form validation and past-date banner; venue editing; follow-up report form; block and report sheets; contact-share revoke dialog. Screen readers (VoiceOver/NVDA) were not used. Real backend responses were not used.
- **Tool and viewports**: Playwright as above; 375, 768, 1280 inspected.
- **Evidence**: sweep screenshots in the session scratchpad (not committed); committed baselines in `frontend/tests/__screenshots__/visual.spec.ts/` (33 PNGs since 2026-11-21); specs `frontend/tests/ui.spec.ts`, `frontend/tests/states.spec.ts`, `frontend/tests/create-circle.spec.ts`, `frontend/tests/visual.spec.ts`, `frontend/tests-live/live.spec.ts`.

### 2. Functional gate

| ID | Route | State | Viewport | Result | Evidence | Notes |
|----|-------|-------|----------|--------|----------|-------|
| F-001 | `/login` | code → persona | all | passed | every spec's `signIn` | Two steps; onboarding entry for Tom |
| F-002 | `/discover` | filter → Suggest → Ask to connect, keyboard only | 1280 | passed | `ui.spec.ts` UX-010 | Toast text matches UX-006 |
| F-003 | `/discover` | AI labels and reasons on every AI card | all | passed | `ui.spec.ts` UX-004 | |
| F-004 | `/discover` | filters work while AI unavailable; Suggest disabled with reason | all | passed | `ui.spec.ts` UX-003 | |
| F-005 | `/discover` | rate limit shows retry time in words | all | passed | `ui.spec.ts` rate limit | |
| F-006 | `/discover` | Private: matching and contacts absent from cards | all | passed | `ui.spec.ts` UX-005 | Mei's challenges hidden from Sam |
| F-007 | `/onboarding/4` | opens on Not listed with consequence summary | all | passed | `ui.spec.ts` UX-001 | |
| F-008 | `/onboarding/3` | draft labelled; help names admin and facilitators | all | passed | `ui.spec.ts` UX-002 | The church sentence produced no tag |
| F-009 | `/connections/[id]` | both sides' sharing state | all | passed | `ui.spec.ts` UX-007 | |
| F-010 | `/events/[id]` | never-registered claim; no names while pending | all | passed | `ui.spec.ts` UX-013 | |
| F-011 | `/events/[id]` | unpublished event | all | passed | `ui.spec.ts` not found | No hint it exists |
| F-012 | `/host/events/[id]` | Attendance lists and code controls; rotate shows Copy | all | passed | `ui.spec.ts` UX-014 | |
| F-013 | `/admin` | approve from queue; decision visible | all | passed | `ui.spec.ts` UX-009 | |
| F-014 | `/circles` | community filter and label | all | passed | `ui.spec.ts` community | |
| F-015 | `/admin` | viewing Private: matching writes the access log | all | passed | sweep `admin-access` | Entry appears in Staff access log |
| F-016 | `/discover` | Suggest slow → Cancel: "Still looking" after 5 s; cancel restores filter results, no AI cards | all | passed | `states.spec.ts` | Added 2026-11-19 |
| F-017 | `/discover` | Suggest `partial`: fewer AI cards than `ok`, no count or "removed" wording | all | passed | `states.spec.ts` | |
| F-018 | `/discover` | Suggest `ai_timeout` and `no_candidates`: reason in words, filter results stay, Suggest re-enabled | all | passed | `states.spec.ts` | |
| F-019 | `/me/profile` | assistant `ai_unavailable`: manual tag picker opens, text kept | all | passed | `states.spec.ts` | MC-006 |
| F-020 | `/me/profile` | assistant `rate_limited`: retry time in words, text kept | all | passed | `states.spec.ts` | |
| F-021 | `/me/profile` | assistant slow → Cancel: text kept, no draft, nothing saved | all | passed | `states.spec.ts` | |
| F-022 | `/me/profile` | failed save (`?mock_fail=1`): error banner, draft kept; second save succeeds | all | passed | `states.spec.ts` | Draft survives reload (server-held) |
| F-023 | `/circles/[id]` | facilitator (Felix): "You facilitate this circle" chip; no Join / Ask to join / Leave; Size 3 members; "Felix · Facilitator" not a button; Sam opens the viewer; Applicants 1 | all | passed | `ui.spec.ts` facilitator spec | Added 2026-11-21 |
| F-024 | `/circles` | facilitator's card: "You facilitate this", 3 members, no join button | all | passed | `ui.spec.ts` facilitator spec | |
| F-025 | `/circles/[id]` | member (Mei): facilitator labelled in member list; "You're a member" and Leave kept | all | passed | `ui.spec.ts` facilitator spec | |
| F-026 | `/circles/[id]` | stale page, leave returns 409 `facilitator_cannot_leave`: reload + toast, no error banner | — | not tested | code reading | Mock cannot make someone a facilitator mid-session |
| F-027 | `/circles` | admin sees **New circle** (secondary outline, shield icon + word, no accent); Mei, Olivia, Felix see nothing | all | passed | `create-circle.spec.ts` UX-017 | Added 2026-11-21 |
| F-028 | `/circles/new` | non-admin: "Only the admin can create circles." + Back to Circles; no form | all | passed | `create-circle.spec.ts` UX-017 | |
| F-029 | `/circles/new` | fields, defaults (approval, Members only, Not set), Topics stop at 6, label field only while its toggle is on, toggle help identical to Settings tab | all | passed | `create-circle.spec.ts` UX-018 | |
| F-030 | `/circles/new` picker | admin pinned first "(you)", rest alphabetical, roles as chips, stage muted; case-insensitive trimmed search; "n people match"; Escape returns focus | all | passed | `create-circle.spec.ts` UX-019 | |
| F-031 | `/circles/new` picker | loading (clock held), error "We couldn't load people." + Try again, no match + Clear search | all | passed | `create-circle.spec.ts` UX-019 | `?mock_fail=1&mock_fail_on=GET /admin/users` |
| F-032 | `/circles/new` | consequence note for another person (Applicants, Settings, logged Private: matching, "They won't get a message") and for self | all | passed | `create-circle.spec.ts` UX-020 | |
| F-033 | `/circles/new` | empty submit: three field messages, focus on Name, then Purpose, then Facilitator; 422 on Name; 404 on Facilitator (focus on Change); 403 banner + Back to Circles; network banner + Try again succeeds; input kept each time | all | passed | `create-circle.spec.ts` UX-021 | `?mock_fail_status=` |
| F-034 | `/circles/new` → `/circles/{id}` | busy "Creating circle…", Cancel and Change disabled, Enter while busy ignored (one circle created); toast names Felix; About · Applicants · Settings; Back → `/circles` (4 cards); Felix sees "You facilitate this", chip, Applicants, Settings | all | passed | `create-circle.spec.ts` UX-022 | |
| F-035 | `/circles/new` | self as facilitator: "Circle created. You facilitate it."; chip; no join; 1 member | all | passed | `create-circle.spec.ts` UX-022 | |
| F-036 | `/circles/new` | Cancel untouched leaves at once; with input Cancel and back link ask "Discard this circle?" with focus on Keep editing; Discard → `/circles`; next visit starts empty | all | passed | `create-circle.spec.ts` UX-023 | Draft reset when the page is hidden (Next.js Activity) |
| F-037 | `/circles/new` (live) | Ada creates a circle naming Felix: `POST /circles` 201, toast, new page; Felix sees the chip, Applicants, Settings | 1280 | passed | `tests-live/live.spec.ts` last test | Real backend on :8000; one circle left in the live DB (frontend.md §9) |
| F-038 | `/circles/new` | server 422 "label needs its tag" (no field name) shown on the label field | — | not tested | code reading | Unreachable from the UI (labels are sent as null when the tag is off); the mock mirrors the rule |

### 3. Mechanical gate

| ID | Check | Tool | Result | Evidence | Notes |
|----|-------|------|--------|----------|-------|
| M-001 | Keyboard, primary task | Playwright keyboard only (Tab / Enter) | passed | `ui.spec.ts` UX-010 | Discover primary task at 1280 only; other screens not keyboard-tested |
| M-002 | Visible focus | computed style + screenshots | passed | UX-010 asserts outline `rgb(194, 65, 12)` | Accent ring from `globals.css` on every control |
| M-003 | Contrast spot check | WCAG 2.x formula on tokens | passed | values below | ink/paper 15.1; muted/paper 5.8; muted/surface 6.1; muted/tint 5.5; white/accent 5.2; white/base-1 16.0; rail group label 10.7; danger 6.6; success 6.4; warn ink 12.4; disabled text 4.55; input border 3.04 (non-text); focus ring/paper 4.9 |
| M-004 | Target size ≥ 24 × 24 | DOM measurement of every visible control | passed after fix | sweep output | Card title links were 22–23 px high (fixed, H-003). Remaining exception: links inside a sentence ("Find people in Discover"), allowed by WCAG 2.5.8 |
| M-005 | Automated a11y scan | axe-core via `@axe-core/playwright` (`npm run test:a11y`, added by `@qa.eng` 2026-11-22) | passed (2026-11-22) | `tests/a11y.spec.ts`, `frontend/test-results/a11y/*.json` | 144 passed, 0 serious/critical, empty known-defects allowlist after the QA-004 fix |
| M-013 | Discover running state contrast (QA-004, WCAG 1.4.3) | axe `color-contrast`; render | passed after fix | `test-results/a11y/{phone,tablet,laptop}--discover-slow.json` (0 violations); `qa004-{phone,laptop}.png` (scratchpad) | Earlier results were at 80% opacity (muted 3.91:1, success 4.10:1). Now full opacity inside a dashed `line-strong` frame headed "Earlier results" with `aria-busy`; muted/surface back to 6.1:1 |
| M-006 | Visual regression | Playwright Test `toHaveScreenshot` | passed | `tests/visual.spec.ts`, 27 baselines (33 from 2026-11-21) | Two consecutive green runs; 33 passed on 2026-11-21 |
| M-007 | Horizontal overflow | `scrollWidth − clientWidth` | passed after fix | sweep | Attendance overflowed 98 px at 375 (fixed, H-004) |
| M-008 | Demo marker on every screen | DOM check | passed | sweep, 78 renders | UX-012 |
| M-009 | Console and page errors | Playwright listeners | passed | sweep | After opting gated routes out of instant validation |
| M-011 | Keyboard, create circle | Playwright keyboard only | passed | `create-circle.spec.ts` UX-019 keyboard (1280) | Tab to Choose → Enter → search focused → type → Tab → Enter → focus on Change; Escape keeps the choice. Form fields themselves are native controls |
| M-012 | Create circle contrast, targets, overflow | token reuse; screenshots | passed (by eye) | 2026-11-21 renders | No new colour or token. Picker rows ≥ 44 px (`min-h-11`); no horizontal overflow seen at 375; not measured by script |
| M-010 | Facilitator circle page overflow and contrast | `scrollWidth > innerWidth`; token check | passed | 2026-11-21 renders | No overflow at 375 or 1280. "· Facilitator" uses muted on paper (5.8:1); the chip uses base-1 (16.0:1) |

### 3b. Visual regression

- **Commands**: `npm run test:visual` (and `npm run test:ui`); both start `next dev` if nothing is running.
- **Browser and viewports**: Chromium headless shell 159; projects `phone` 375 × 812, `tablet` 768 × 1024, `laptop` 1280 × 800. Clock frozen at 2026-11-17 10:00 HKT; `maxDiffPixelRatio` 0.01.
- **Snapshot directory**: `frontend/tests/__screenshots__/visual.spec.ts/` (11 states × 3 viewports since 2026-11-21).
- **2026-11-21 new baselines (create circle)**: `circle-new-{phone,tablet,laptop}` (empty form, full page) and `circle-new-picker-{phone,tablet,laptop}` (picker open, viewport-size capture because the modal backdrop covers only the viewport). Written with `--update-snapshots=missing` after the Human judgment pass below found no high-severity issue; no existing snapshot was rewritten, and all 27 existing ones still pass. The existing baselines all use non-admin personas on `/circles` (Mei), so the New circle button changes none of them. The operator looked at and accepted the six new files on 2026-11-21.
- **2026-11-21 H-011 (admin on a circle they manage but don't belong to)**: no snapshot affected; every circle baseline uses a non-admin persona (Mei on `/circles`) or `/circles/new`. `test:visual` 33 passed with no file changed.
- **2026-11-22 QA-004**: no snapshot affected; no baseline captures the Suggest running state. `test:visual` 33 passed with no file changed.
- **2026-11-21 drift, awaiting operator**: after the facilitators-are-members change, `circles-{phone,tablet,laptop}` and `discover-{phone,tablet,laptop}` (and the circle cards in `discover-ai-*` / `discover-unavailable-*` where shown) render member counts 3 / 2 / 1 where the baselines show 2 / 1 / 0. All 27 still pass (diff under 0.01). No snapshot was written; refresh only via `*update-visual-baselines` with operator approval.
- **Last baseline**: first baseline, captured 2026-11-17 by `frontend-eng` after the Human judgment findings below were fixed (no open high-severity finding). Full-page captures include the fixed tab bar / Suggest bar where the page was scrolled to; that is how Playwright stitches full pages, not a layout bug. **Accepted by the operator 2026-11-17** after viewing all 27 in Preview; any later change goes through `*update-visual-baselines`. **Refreshed 2026-11-21** (operator-approved `*update-visual-baselines`): the 12 `circles-*`, `discover-*`, `discover-ai-*` and `discover-unavailable-*` snapshots, for the facilitator-inclusive member counts (Founders' Table 3, Faith & Work 2, Filipino Founders 1); `circles-laptop` checked by eye.

### 4. Human judgment gate

| ID | Finding | Route | State | Viewport | User impact | Severity | Resolution | Evidence |
|----|---------|-------|-------|----------|-------------|----------|------------|----------|
| H-001 | Step 3 had two competing actions: accent "Continue" beside an outline "Save these", and Continue left the draft unsaved | `/onboarding/3` | draft | 375 | Someone could move on believing their tags were saved | high | fixed: *Save these* is the step's accent action and goes to step 4; the other button reads "Continue without saving tags" (outline) | `onboarding-3-draft-375` |
| H-002 | `sm:` classes had no effect (the token file keeps only md/lg/xl), so label/value lists stacked on wide screens | `/admin`, `/connections/[id]`, event pages | populated | 768, 1280 | Admin detail panel twice as tall; harder to scan | medium | fixed: switched to `md:` | `admin-queue-1280` |
| H-003 | Circle and event title links were below 24 px high | cards | populated | all | Small targets on touch | medium | fixed: `min-h-6` | sweep target check |
| H-004 | Attendance table wider than the phone; the action column was off-screen | `/host/events/[id]` | Attendance | 375 | Host could not mark attendance without side-scrolling | high | fixed: stacked rows at every width | `host-attendance-375` |
| H-005 | Request card squeezed name and summary into a narrow column beside the buttons | `/connections` | Needs your reply | 375 | Hard to read who is asking | medium | fixed: stacks on phones | `connections-phone` baseline |
| H-006 | Next.js dev badge covered the rail's "Signed in as" name and appeared in baselines | all | — | 1280 | Dev only; noisy baselines | low | fixed: `devIndicators: false` | sweep vs baselines |
| H-007 | Rate-limit reason appears twice on phones (banner + line under the fixed Suggest bar) | `/discover` | rate-limited | 375 | Slight repetition | low | fixed (operator decision 2026-11-17): banner hidden below `md`; the line under the Suggest bar stays, and the live region still announces the fallback. Asserted per viewport in `ui.spec.ts` rate limit | `discover-ratelimited-375` |
| H-008 | Matches the prototype's hierarchy: one accent action, AI cards marked by an azure edge and the "Suggested by AI · why:" label, filter cards plainly labelled; tone is host-like ("Who would you like to meet?") with no ranks or badges | `/discover` | populated, AI | all | — | — | accepted | `discover-ai-1280` |
| H-010 | Facilitator saw *Ask to join* on their own circle (operator report) | `/circles/[id]` | facilitator | all | Confusing; implied the facilitator was outside their own circle | high | fixed (operator decision 2026-11-21): chip "You facilitate this circle" replaces join/leave; member list labels facilitators. The chip sits in the action row where Join was, so the page keeps one status line; the label is muted text inside the outline chip so names stay primary | `felix-circle-375`, `felix-circle-1280` (scratchpad) |
| H-011 | After creating, the admin's new circle page showed the accent **Ask to join** (the admin is not a member unless they chose themselves). This was the circle page for an admin on any circle they manage but don't belong to | `/circles/{id}` | admin, not a member or applicant | all | The first thing the admin saw after creating was an invitation to join | low | fixed (operator decision 2026-11-21): no Join / Ask to join; the action row shows one muted line, "You manage this circle as the admin." (`text-meta text-muted`), above Applicants and Settings, which stay. Chosen over showing nothing because ux.md's circle-page pattern keeps one status in the action row (the facilitator chip, "You're a member", the applicant chip), and an empty row would leave the admin wondering why no action is offered; chosen over a chip because the admin is not a participant in the circle, so it is plain muted text like ux.md's other explanatory lines ("Only members can see who is in this circle.", "Registering for an event doesn't make you a member."), not a status pill. Signal: `pending_applications != null` (set only when `can_manage_circle`, backend `circles.detail()` and the mock) and `!i_am_facilitator` and `my_membership === "none"`; an admin who is a member or applicant keeps the usual chip and Leave / Withdraw. Circle **cards** on lists are unchanged (they carry no manage signal) | `h011-{phone,tablet,laptop}.png` (scratchpad), `ui.spec.ts` H-011, `create-circle.spec.ts` UX-022 |
| H-012 | ux.md says the admin lands on "About · Applicants (0) · Settings"; the Tabs component shows counts only when above 0, so the tab reads "Applicants" | `/circles/{id}` | just created | all | None; zero is implied | low | accepted: existing Tabs behaviour, unchanged | `create-circle.spec.ts` UX-022 |
| H-013 | Picker error reads "We couldn't load people." with *Try again* (the shared ErrorBanner wording) where ux.md says "Couldn't load people" with Retry; the create failure banner also uses *Try again* | `/circles/new` | picker error, network | all | None; same meaning, consistent with every other retry in the app | low | accepted | `phone-09-picker-error.png` |
| H-014 | The seeded admin's display name is "Ada (Admin)", so the pinned row reads "Ada (Admin) (you)" | `/circles/new` | picker | all | Slightly repetitive | low | accepted: seed data (backend and mock), not UI | `circle-new-picker-*` |
| H-015 | A server 404 or 422 tried to focus the field while the controls were still disabled (busy), so focus was lost | `/circles/new` | 404 | all | Keyboard and screen-reader users lost their place after a refused create | medium | fixed: focus moves after the busy state clears | `create-circle.spec.ts` UX-021 404 |
| H-016 | Full-page capture of the open picker dimmed only the top of the page, which would make a misleading baseline | `/circles/new` | picker | all | Baseline only | low | fixed: picker baselines are viewport-size | `circle-new-picker-*` |
| H-017 | Hierarchy matches the spec: one accent (Create circle) per view; New circle is outline with the Admin shield; on phones New circle wraps under the lede, Create/Cancel are full width; at 768 and 1280 the button sits at the header's right and selects pair in two columns; picker is a bottom sheet on phones with search pinned above the scrolling list | `/circles`, `/circles/new` | populated | all | — | — | accepted | `circle-new-*` baselines, scratchpad renders |
| H-009 | Divergence from ux.md §4: added Toast, Sheet, Toggle, Card and Field components | all | — | all | None observed; reuse tokens | low | accepted: operator approved all five on 2026-11-19 (Sheet implied by ux.md §6; the others reuse approved tokens) | frontend.md Open Questions |

### 5. Findings

1. **H-001** (high, fixed) — `/onboarding/3`, draft, 375: the unsaved-draft trap is gone; *Save these* is now the primary and advances.
2. **H-004** (high, fixed) — `/host/events/[id]` Attendance, 375: rows stack; no overflow at any width.
3. **H-002** (medium, fixed) — breakpoint classes on detail lists.
4. **H-003** (medium, fixed) — title link targets.
5. **H-005** (medium, fixed) — request card on phones.
6. **H-007** (low, fixed) — rate-limit reason now shown once on phones.
7. **H-009** (low, accepted) — the five inventory additions were approved by the operator.
8. **H-006** (low, fixed) — dev badge.
9. **H-010** (high, fixed 2026-11-21) — `/circles/[id]`, facilitator: no join/leave; "You facilitate this circle" chip; facilitators labelled in the member list.
10. **H-015** (medium, fixed 2026-11-21) — `/circles/new`: focus after a refused create now lands on the named field.
11. **H-011** (low, fixed 2026-11-21) — `/circles/[id]`, admin not a member: no join; muted line "You manage this circle as the admin."
12. **H-012, H-013, H-014** (low, accepted) — zero count hidden on Applicants; shared retry wording; "Ada (Admin) (you)".
13. **H-016** (low, fixed) — picker baselines captured at viewport size.
14. **QA-004** (serious, fixed 2026-11-22) — `/discover` while Suggest runs: earlier results kept full text contrast; the stale cue is the dashed frame and "Earlier results" heading, not opacity (M-013).

#### Visual uplift (2026-11-29, ux.md §9)

Renderer: Playwright / Chromium, mocked API. Viewports rendered: 375 × 812, 768 × 1024, 1280 × 800. Inspected by eye: events, event (upcoming, past, unconfirmed), circles, circle (member, facilitator), Discover and Connections; not every route at every width. Screenshots are local and not committed; the proposed baselines are the durable evidence.

| ID | Route, state, viewport | Impact | Severity | Resolution |
|----|------------------------|--------|----------|------------|
| VU-01 | All covers, all widths | Covers rendered with no colour: Tailwind had dropped the unused theme variables. The suites passed | High | Fixed (`@theme static`); UX-026 now asserts the painted colour |
| VU-02 | Circle and event heroes, 1280 | Hills had a hard vertical edge | Medium | Fixed |
| VU-03 | `/circles` | Neighbouring circles got the same cover | Low | Fixed (stronger hash mix). Two records can still share a cover |
| VU-04 | `/circles/[id]` Membership card | Stray space below the actions | Low | Fixed |
| VU-05 | Event hero, 375 | Month crowded the back pill | Low | Fixed |
| VU-06 | `/events/[id]` ended, 375 | *I was there* starts below the first screen; the card's *Confirm my attendance* on the first screen jumps to it | Low | Accepted by design (§9.4) |

Visual regression: **passed** (33 of 33) after the operator accepted the look and all 33 new baselines on 2026-11-29 (`frontend/tests/visual.spec.ts`, `frontend/tests/__screenshots__/visual.spec.ts/`). Human judgment by the operator: **accepted** from six renders.

#### Relationship journal and End this connection (2026-11-29, ux.md §10)

Renderer: Playwright 1.65.1 / Chromium, mocked API. Rendered at 375 × 812, 768 × 1024 and 1280 × 800 in 18 states by `tests/journal.spec.ts` (`JOURNAL_SHOTS=<dir>`). **Looked at by eye** (not every state at every width): person page (375, 1280), prep (375, 768, 1280), save failed (1280), no longer connected (375), blocked (768), notes unavailable (1280), end dialog (375), leave dialog (375), list with every section (375, 1280), list (768), empty list (375), Past open (375), export (375). Kept in `project-context/2.build/screenshots/journal/` (17 files; the full-page ones show the fixed tab bar mid-page, a capture artefact).

| Gate | Result |
|------|--------|
| Functional | `journal.spec.ts` 151 passed (148 in one run, then 3 for a test added last), 2 skipped by design |
| Keyboard | Whole journey by Tab, Enter, Space and Escape at all three widths, with a focus-ring check on each stop. Passed |
| axe (WCAG A / AA) | 13 new states + 2 existing, three widths: 0 violations of any impact. "Incomplete" contrast on dialog and sheet text over a backdrop needs a person |
| Contract | No horizontal scroll at any width; at most one accent-filled button; privacy text word for word |
| Real backend | Journal walk-through passed on a scratch database with the production CSP |

| ID | Route, state, viewport | Impact | Severity | Resolution |
|----|------------------------|--------|----------|------------|
| J-01 | Person card menu, all screens and widths | *Block* and *Report* closed as soon as they opened: nobody could block or report from a card. Present before this slice | High | Fixed in `useDialog`; Block covered by UX-039, UX-041 and axe, Report by its own test |
| J-02 | `/connections`, leaving with a Past entry open | Its notes stayed in the hidden page's DOM on other screens | High | Fixed (`ResetOnHide`); tested |
| J-03 | `/connections` chapter | "You met" could have been the other person's report | High | Fixed ("reported by you" when unsure); tested. Backend field requested |
| J-04 | Open items, ticking | Focus jumped back to the ticked item after the person had moved on | Medium | Fixed; found by the keyboard pass |
| J-05 | Prep card | Profile questions read as if they were "From your open items" | Medium | Fixed (own section) |
| J-06 | Person page, phones | Double gap between Open items and the person card | Low | Fixed |
| J-07 | Past connections | Note date and *Open items* not bold; *Show notes* indented | Low | Fixed |
| J-08 | Person page, 1280, Blocked or unavailable | Left column is nearly empty beside a long right column | Low | Accepted by design (§10.3 order) |
| J-09 | Person card on the person page | *Open connection* links to the page it is on (as before this slice) | Low | Open, for `@ux.designer` |

Visual regression: **passed** (33 of 33) after the operator approved new `connections-phone`, `-tablet` and `-laptop` baselines on 2026-11-29. No baseline covers the person page. **Human judgment by the operator: pending.** Not tested: screen readers, browser Back with unsaved text, zoom to 200 %.

#### Catch-up log (2026-11-30, ux.md §11)

Rendered at three widths by `tests/catch-ups.spec.ts`; looked at by eye: empty (375), list after a save (375), form (1280). Kept in `screenshots/journal/`. Functional 30 passed; keyboard passed; axe 0 violations in two new states at three widths; live walk-through passed. J-03 is closed at its source: only the reader's own entries are sent. No new finding. Visual regression passed (33 of 33) with the `connections-*` baselines the operator approved on 2026-11-30. The older screenshots of the person page, list and dialogs in that folder predate this change. **Human judgment by the operator: accepted** ("looks ok", 2026-11-30, Catch-ups section in the running app). Not tested: screen readers; the native date picker on a phone.

#### Discover "One at a time" (2026-11-30, ux.md §12)

Rendered and exercised at 375, 768 and 1280 by `tests/discover-one.spec.ts`, keyboard pass at all three. Looked at by eye: first screen (375), suggested letter with the rows open (375, 1280), circle (375), event (768), end card (375); all 15 cropped avatars at 192 and 40 px. axe: 0 serious or critical in 13 One at a time and 7 list states at three widths. On a phone's first screen the image, name and lead sit above the Suggest bar. Live journey passed on the production build. One finding, fixed: a withdrawn request could stay "Requested" in the letter.

Not done: screen reader; (visual baselines and look approved by the operator 2026-11-30). Avatar 24 (paper boats) is cropped closer and stays the weakest at chip size.

### 6. Remaining limitations

- Open human-judgment findings: none. H-011 covers the circle page only; an admin still sees *Join circle* / *Ask to join* on circle **cards** in lists (`CircleCard` has no manage signal), outside the operator's decision.
- Create circle: no screen reader (axe covers `circle-new`, `circle-new-picker` and `circle-new-refused` since 2026-11-22); tab order of the whole form was not walked, only the picker path; browser Back and tab close are not guarded (ux.md assumption).
- **Not tested**: keyboard on screens other than Discover; screen readers; the states listed under §1 *Not tested*; any real backend response (integration).
- The mock's AI reasons are rule-based stand-ins; reason length, wrapping and tone with real model output are untested.

## Sources

- `project-context/1.define/ux.md`, `prototypes/discover.html`, `prd.md`, `user-stories/`
- `project-context/2.build/frontend.md`
- `frontend/tests/ui.spec.ts`, `frontend/tests/states.spec.ts`, `frontend/tests/create-circle.spec.ts`, `frontend/tests/visual.spec.ts`, `frontend/tests-live/live.spec.ts`, `frontend/tests/__screenshots__/visual.spec.ts/`
- `.claude/skills/product-design/accessibility.md`, `.claude/skills/visual-regression/SKILL.md`

## Assumptions

- Checking against the mocked API is enough for this review; the integration review repeats the functional gate on the real backend.
- Full-page screenshots that show fixed bars mid-page are a capture artefact and accepted as such.

## Open Questions

- None open from the human-judgment gate (H-007 resolved 2026-11-17; H-009 accepted 2026-11-19). `@ux.designer` should add Sheet, Toast, Toggle, Card and Field to ux.md §4 at the next revision.
- ~~Operator: approve or decline refreshing the `circles-*` and `discover-*` baselines.~~ Approved and refreshed 2026-11-21 (§3b).
- `@ux.designer`: the facilitator chip and "· Facilitator" member label (H-010) are not in ux.md's circle page spec.
- ~~Operator / `@ux.designer`: should the admin see *Ask to join* on a circle they manage but don't belong to (H-011)?~~ Resolved 2026-11-21: no; muted line instead (§4).
- `@ux.designer` (spec drift, ux.md not patched): the circle page spec has no admin-not-member state; add "You manage this circle as the admin." in place of join (H-011). ux.md UX-022 / §2 success still describe only the tabs.
- Operator: should circle **cards** in lists also hide Join for the admin? Needs a manage signal on `CircleCard` (backend) or a role check on the client; not changed.
- ~~Operator: look at the six new `circle-new-*` baselines (§3b).~~ Accepted 2026-11-21.
- ~~Operator: look at the 27 first baselines before they are relied on in CI.~~ Resolved 2026-11-17: accepted.

## Audit

- 2026-11-17T11:50Z — persona: `frontend-eng` — action: `review-ui` — renderer: Playwright 1.65.1 / Chromium headless shell 159 — viewports: 375 × 812, 768 × 1024, 1280 × 800 — `project.mode`: greenfield — API: mocked — results: functional 37 passed / 2 skipped (by design), visual 27 passed on two consecutive runs.
- 2026-11-17 — persona: `frontend-eng` — action: `review-ui` (operator gate) — operator accepted the 27 first baselines; no snapshot files changed.
- 2026-11-17 — persona: `frontend-eng` — action: `review-ui` (fix H-007) — rate-limit banner hidden below `md` per operator decision; lint, tsc and Playwright 64 passed / 2 skipped; no baseline affected.
- 2026-11-19 — persona: `frontend-eng` — action: `review-ui` (operator gate) — operator accepted H-009 (Sheet, Toast, Toggle, Card, Field); no code change.
- 2026-11-19 — persona: `frontend-eng` — action: `review-ui` (Harden: failure states) — added `tests/states.spec.ts` (8 states × 3 viewports, F-016 to F-022); no app change needed. Full suite 88 passed / 2 skipped; `states.spec.ts` stable over `--repeat-each=2` (48 passed). Lint and tsc pass.
- 2026-11-21 — persona: `frontend-eng` — action: `review-ui` (facilitators are members, operator decision 2026-11-21) — renderer: Playwright 1.65.1 / Chromium — viewports: 375 × 812, 1280 × 800 by hand, all three in specs — API: mocked — results: `test:ui` 70 passed / 2 skipped; `test:visual` 27 passed; no snapshot files changed; baseline content drift recorded in §3b.
- 2026-11-21 — action: `update-visual-baselines` (operator-approved, main session) — 12 snapshots regenerated with `--update-snapshots=all --grep "circles|discover"`; full visual suite 27 passed afterwards.
- 2026-11-21 — persona: `frontend-eng` — action: `review-ui` (admin create-circle flow, ux.md UX-017 to UX-023) — renderer: Playwright 1.65.1 / Chromium — viewports: 375 × 812, 768 × 1024, 1280 × 800 rendered and inspected by hand — API: mocked, plus one live run against the backend on :8000 — results: `test:ui` 122 passed / 4 skipped (keyboard-only tests run at 1280); `test:visual` 33 passed; 6 new baselines written (`circle-new-*`, `circle-new-picker-*`), no existing snapshot changed; live create step passed (F-037). Findings H-011 to H-017.
- 2026-11-21 — persona: `frontend-eng` — action: `review-ui` (H-011 fix, operator decision 2026-11-21; operator accepted the six `circle-new-*` baselines) — renderer: Playwright 1.65.1 / Chromium — viewports: 375 × 812, 768 × 1024, 1280 × 800 rendered (Ada on Founders' Table) and inspected at 375 and 1280 — API: mocked; no live run (same `pending_applications` signal as the backend) — results: lint and tsc clean; `test:ui` 128 passed / 4 skipped; `test:visual` 33 passed; no snapshot file changed. No model calls.
- 2026-11-22 — persona: `frontend-eng` — action: `review-ui` (QA-004 fix, operator-approved 2026-11-22) — renderer: Playwright 1.65.1 / Chromium — viewports: 375 × 812 and 1280 × 800 rendered and inspected (Mei, `mock_ai=slow`, after 5 s); axe at all three — API: mocked — results: lint and tsc clean; `test:ui` 128 passed / 4 skipped; `test:visual` 33 passed, no snapshot changed; `test:a11y` 144 passed, 0 serious/critical. No model calls.
- 2026-11-29 — persona: `frontend-eng` — action: `*review-ui` (visual uplift, ux.md §9) — findings VU-01 to VU-06; baselines not updated; operator judgment pending. Model: claude-opus-5-5.
- 2026-11-29 — persona: `frontend-eng` — action: `update-visual-baselines` (operator-approved) — 33 snapshots regenerated; rerun 33 passed.
- 2026-11-29 — persona: `frontend-eng` — action: `*review-ui` (PRD v1.3 slice 1, ux.md §10) — findings J-01 to J-09; baselines not updated; operator judgment pending. Model: claude-opus-5-5.
- 2026-11-29 — persona: `frontend-eng` — action: `update-visual-baselines` (operator-approved) — 3 snapshots regenerated; rerun 33 passed.
- 2026-11-30 — persona: `frontend-eng` — action: `*review-ui` (catch-up log) — no new finding; `connections-phone` baseline pending. Model: claude-opus-5-5.
- 2026-11-30 — operator accepted the Catch-ups section from the running app.
- 2026-11-30 — persona: `frontend-eng` — action: `*review-ui` (Discover one at a time) — one finding, fixed; 15 visual snapshots pending operator approval. Model: claude-opus-5-5.
- 2026-11-30 — operator looked at and approved all 15 Discover snapshots; `test:visual` 39 passed.
