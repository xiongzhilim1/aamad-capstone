# UX Review — Peers & Circles (capstone MVP)

## Context & Instructions
Rendered-interface review of the greenfield MVP surfaces in `ux.md`, by `@frontend.eng` (`*review-ui`, product-design Review mode). Everything was rendered in Chromium and inspected as screenshots; nothing here is claimed from source reading alone. The API is the typed mock (`frontend.md` §2), so this reviews the UI, not the integration. An LLM self-review is not the sole acceptance decision: the operator's look at the baselines is still owed (§3b).

## Input Requirements

**UX specification**: `project-context/1.define/ux.md` (approved 2026-11-15)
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
- **Not tested**: code entry wrong / expired / locked messages; declined claim; event draft form validation and past-date banner; venue editing; follow-up report form; block and report sheets; contact-share revoke dialog. Screen readers (VoiceOver/NVDA) were not used. Real backend responses were not used.
- **Tool and viewports**: Playwright as above; 375, 768, 1280 inspected.
- **Evidence**: sweep screenshots in the session scratchpad (not committed); committed baselines in `frontend/tests/__screenshots__/visual.spec.ts/` (27 PNGs); specs `frontend/tests/ui.spec.ts`, `frontend/tests/visual.spec.ts`.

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

### 3. Mechanical gate

| ID | Check | Tool | Result | Evidence | Notes |
|----|-------|------|--------|----------|-------|
| M-001 | Keyboard, primary task | Playwright keyboard only (Tab / Enter) | passed | `ui.spec.ts` UX-010 | Discover primary task at 1280 only; other screens not keyboard-tested |
| M-002 | Visible focus | computed style + screenshots | passed | UX-010 asserts outline `rgb(194, 65, 12)` | Accent ring from `globals.css` on every control |
| M-003 | Contrast spot check | WCAG 2.x formula on tokens | passed | values below | ink/paper 15.1; muted/paper 5.8; muted/surface 6.1; muted/tint 5.5; white/accent 5.2; white/base-1 16.0; rail group label 10.7; danger 6.6; success 6.4; warn ink 12.4; disabled text 4.55; input border 3.04 (non-text); focus ring/paper 4.9 |
| M-004 | Target size ≥ 24 × 24 | DOM measurement of every visible control | passed after fix | sweep output | Card title links were 22–23 px high (fixed, H-003). Remaining exception: links inside a sentence ("Find people in Discover"), allowed by WCAG 2.5.8 |
| M-005 | Automated a11y scan | — | not tested | — | No axe run. Landmarks, labels and roles were checked by the specs' role-based locators only |
| M-006 | Visual regression | Playwright Test `toHaveScreenshot` | passed | `tests/visual.spec.ts`, 27 baselines | Two consecutive green runs |
| M-007 | Horizontal overflow | `scrollWidth − clientWidth` | passed after fix | sweep | Attendance overflowed 98 px at 375 (fixed, H-004) |
| M-008 | Demo marker on every screen | DOM check | passed | sweep, 78 renders | UX-012 |
| M-009 | Console and page errors | Playwright listeners | passed | sweep | After opting gated routes out of instant validation |
| M-010 | Facilitator circle page overflow and contrast | `scrollWidth > innerWidth`; token check | passed | 2026-11-21 renders | No overflow at 375 or 1280. "· Facilitator" uses muted on paper (5.8:1); the chip uses base-1 (16.0:1) |

### 3b. Visual regression

- **Commands**: `npm run test:visual` (and `npm run test:ui`); both start `next dev` if nothing is running.
- **Browser and viewports**: Chromium headless shell 159; projects `phone` 375 × 812, `tablet` 768 × 1024, `laptop` 1280 × 800. Clock frozen at 2026-11-17 10:00 HKT; `maxDiffPixelRatio` 0.01.
- **Snapshot directory**: `frontend/tests/__screenshots__/visual.spec.ts/` (9 states × 3 viewports).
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

### 6. Remaining limitations

- Open human-judgment findings: none.
- **Not tested**: automated accessibility scan (M-005); keyboard on screens other than Discover; screen readers; the states listed under §1 *Not tested*; any real backend response (integration).
- The mock's AI reasons are rule-based stand-ins; reason length, wrapping and tone with real model output are untested.

## Sources

- `project-context/1.define/ux.md`, `prototypes/discover.html`, `prd.md`, `user-stories/`
- `project-context/2.build/frontend.md`
- `frontend/tests/ui.spec.ts`, `frontend/tests/visual.spec.ts`, `frontend/tests/__screenshots__/visual.spec.ts/`
- `.claude/skills/product-design/accessibility.md`, `.claude/skills/visual-regression/SKILL.md`

## Assumptions

- Checking against the mocked API is enough for this review; the integration review repeats the functional gate on the real backend.
- Full-page screenshots that show fixed bars mid-page are a capture artefact and accepted as such.

## Open Questions

- None open from the human-judgment gate (H-007 resolved 2026-11-17; H-009 accepted 2026-11-19). `@ux.designer` should add Sheet, Toast, Toggle, Card and Field to ux.md §4 at the next revision.
- ~~Operator: approve or decline refreshing the `circles-*` and `discover-*` baselines.~~ Approved and refreshed 2026-11-21 (§3b).
- `@ux.designer`: the facilitator chip and "· Facilitator" member label (H-010) are not in ux.md's circle page spec.
- ~~Operator: look at the 27 first baselines before they are relied on in CI.~~ Resolved 2026-11-17: accepted.

## Audit

- 2026-11-17T11:50Z — persona: `frontend-eng` — action: `review-ui` — renderer: Playwright 1.65.1 / Chromium headless shell 159 — viewports: 375 × 812, 768 × 1024, 1280 × 800 — `project.mode`: greenfield — API: mocked — results: functional 37 passed / 2 skipped (by design), visual 27 passed on two consecutive runs.
- 2026-11-17 — persona: `frontend-eng` — action: `review-ui` (operator gate) — operator accepted the 27 first baselines; no snapshot files changed.
- 2026-11-17 — persona: `frontend-eng` — action: `review-ui` (fix H-007) — rate-limit banner hidden below `md` per operator decision; lint, tsc and Playwright 64 passed / 2 skipped; no baseline affected.
- 2026-11-19 — persona: `frontend-eng` — action: `review-ui` (operator gate) — operator accepted H-009 (Sheet, Toast, Toggle, Card, Field); no code change.
- 2026-11-19 — persona: `frontend-eng` — action: `review-ui` (Harden: failure states) — added `tests/states.spec.ts` (8 states × 3 viewports, F-016 to F-022); no app change needed. Full suite 88 passed / 2 skipped; `states.spec.ts` stable over `--repeat-each=2` (48 passed). Lint and tsc pass.
- 2026-11-21 — persona: `frontend-eng` — action: `review-ui` (facilitators are members, operator decision 2026-11-21) — renderer: Playwright 1.65.1 / Chromium — viewports: 375 × 812, 1280 × 800 by hand, all three in specs — API: mocked — results: `test:ui` 70 passed / 2 skipped; `test:visual` 27 passed; no snapshot files changed; baseline content drift recorded in §3b.
- 2026-11-21 — action: `update-visual-baselines` (operator-approved, main session) — 12 snapshots regenerated with `--update-snapshots=all --grep "circles|discover"`; full visual suite 27 passed afterwards.
