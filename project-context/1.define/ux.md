# UX Specification — Entrepreneur Peers, Circles & Events

## Context & Instructions
Interaction and visual contract for the capstone MVP, produced by `@ux.designer` `*design-ux` (product-design Shape mode). It links to the PRD and SAD rather than repeating them. Implemented tokens will live in the frontend codebase (`frontend/app/tokens.css` plus the Tailwind theme, if used), not here. No requirement, backend capability or chat/dashboard default is invented here.

## Input Requirements

**PRD**: `project-context/1.define/prd.md` (v1.1)
**SAD**: `project-context/1.define/sad.md` (v1, 2026-11-15)
**User Stories** (when present): `project-context/1.define/user-stories/` (US-001 to US-024)
**Design-system mode**: `create` (operator answer 2026-11-15; `aamad.config.yml` has no `ui` section)
**Design-system source** (adopt): N/A
**Review / as-is UI** (brownfield): N/A (greenfield)

## UX Specification — Generate All Sections Below

### 1. User and task

- **Who is acting**:
  - **Participants** at three stages (seasoned, new, aspiring), often on a phone just after a meetup. Some are faith-centred and many are not; faith is never assumed.
  - **Organisers** drafting events and confirming who attended.
  - **Circle facilitators** admitting members.
  - **The admin**, approving events and handling reports, usually on a laptop.
- **What they need to accomplish**: turn "people I met" into ongoing peers and circles, on their own terms (PRD §1).
- **The primary action**:
  - *Participant*: find a relevant person or circle and send one request (Discover).
  - *Admin*: clear the event approval queue.
- **Constraints that shape the experience**:
  - Consent comes first, and **nothing is visible by default** (MN-001), so the UI must explain visibility before asking.
  - AI suggestions take up to about 15 s (SAD MC-003), and the AI can be unavailable, in which case filters must still work (MC-005).
  - "Matching only" fields are seen by the AI, the admin and the user's own circle facilitators (MD-022). The label must say so honestly.
  - Synthetic data only: a persistent "Demo · synthetic data" marker (NFR-009).
  - WCAG 2.2 AA contrast; 24×24 px minimum targets; keyboard-operable primary tasks.

### 2. Flow and structure

![Core participant journey: from a meetup to an ongoing circle](../diagrams/ux-designer/core-journey.svg)

The editable source of this figure is `project-context/diagrams/ux-designer/core-journey.html`.

- **Entry points**: the demo access code → persona picker (US-001) → onboarding the first time (US-023) → Discover. An event share link (from an approved event) → the event page.
- **Navigation**, labelled with icon plus word (from the operator's ideation, J07):
  - **Participant tabs**: `Discover` · `Connections` · `Circles` · `Events` · `Profile`. A bottom tab bar on phones; a left rail at ≥ 1024 px.
  - **Role tools**: `Host tools` (organisers, facilitators) and `Admin` (admin) appear as a separate group below the participant tabs, not mixed in (ideation J01).
- **Screen hierarchy**:
  1. **Onboarding** (US-023, US-024): one question per screen (ideation J05). Name and stage → looking for → "Tell us about your business" (free text → Summarise → editable tags; each field is *Public* or *Private: matching*) → visibility choice, preselected "Not listed", with a plain consequence summary. A step indicator shows 1/4 to 4/4, and "Skip for now" is available on screens 2 and 3.
  2. **Discover** (US-005, US-006): the filter bar (stage, interests/challenges, area, meeting preference, circle faith tag) and the **Suggest for me** button. Results are a list of person and circle cards. Cards with AI reasons carry a "Suggested by AI · why:" line. Primary card action: `Ask to connect` (people) or `Ask to join` / `Join` (circles). **Prototype: see §8.**
  3. **Connections** (US-007 to US-010, US-021), an activity queue (ideation J06) with three sections: *Needs your reply* · *Waiting on them* · *Connected*. A connection page offers **Share contact details** with a consequence summary ("Both of you must turn this on. Once seen, details can't be unseen.") and the follow-up report.
  4. **Circles** (US-011, US-016, US-017): a list, then a circle page (purpose, admission policy, gatherings, member list per visibility). Facilitators get an *Applicants* tab.
     - *Facilitators are members (operator decision 2026-11-21)*: a facilitator is a member of every circle they facilitate. On the circle page, the action row shows one chip, **"You facilitate this circle"**, where Join / Ask to join / Withdraw / Leave would be; a facilitator gets none of those buttons. Their circle card reads "You facilitate this" with *Open circle*. The member list includes facilitators, each labelled **"Name · Facilitator"**; that label is not a button, so the Private: matching viewer is never offered for a facilitator (facilitation grants no extra staff access, MD-022). Member counts include facilitators, each counted once. A facilitator never appears in their own circle's *Applicants* queue.
     - *Admin creates a circle (scope addition, approved 2026-11-21)*: the admin sees **New circle** on the Circles list and creates a circle with a named facilitator. Full flow in "Admin: create a circle" below.
     - *Admin on a circle they manage but don't belong to (operator decision 2026-11-21, `ux-review.md` H-011; recorded 2026-11-22)*: when the admin manages a circle but is not its facilitator, a member or an applicant, the action row shows one muted line, **"You manage this circle as the admin."** (meta size, muted text, not a chip), in place of Join / Ask to join. *Applicants* and *Settings* stay. An admin who is a member or applicant keeps the usual chip and Leave / Withdraw. Circle **cards** on lists are intentionally unchanged and still show Join / Ask to join (operator decision).
  5. **Events** (US-012 to US-015, US-004, US-019, US-020): a list, then an event page with stage tabs (ideation J04): *Details* · *Going* · *After the event*. The *After the event* tab holds the reconnection opt-in and list, shown only to attendees whose attendance is confirmed. People not yet confirmed see **I was there**, which opens a short sheet: *Enter the event code* (confirms at once) or *Ask the host to confirm* (pending). Past-dated events carry an "Added after the event" label. Organisers get *Host tools*: draft → submit (any date, including past); *Attendance*, with three lists: registrants to mark, *Claims* (Approve / Decline), and *Joined by code* (Remove), plus the event code with Copy, Rotate and Turn off.
  6. **Admin**: *Event queue* (approve/reject with an optional reason), *Reports*, *Venues*, *Roles*, *Staff access log*, *Metrics* (synthetic-labelled).
- **Admin: create a circle (scope addition, operator decision and approval 2026-11-21)**. Uses the existing `POST /circles` (admin only, body `CircleCreate`) and `GET /admin/users`; no backend change. Traces to PRD FR-010 and the PRD assumption "circle creation is limited to the admin and facilitators the admin appoints" (OQ-04 default).
  - **Entry**: a **New circle** button in the Circles list header (the `PageHeader` action slot), rendered only when the signed-in user has the `admin` role. Secondary variant (base-1 outline) with the same shield icon as the *Admin* role-tools link, plus the word (J07). *Why here and not under Admin*: J01 separates role tools in **navigation** so participants never see them mixed into their tabs; it does not require admin actions to live away from their object. Creating a circle is an action on the Circles collection, and its result appears there, so the button sits on the list but is visibly marked as an admin tool by its icon and never takes the accent (the accent stays free for participant actions). Participants, organisers and facilitators see no button and no disabled placeholder. One entry point only; no Admin tab is added.
  - **Route**: `/circles/new`, a full page (not a Sheet), because the form is long and holds its own Sheet (the facilitator picker). Header "New circle"; lede "You choose who facilitates it. Details can be changed later in the circle's Settings." A "← Circles" back link as on the circle page. A non-admin who opens the URL sees a permission panel, "Only the admin can create circles.", with *Back to Circles*; the form is not rendered.
  - **Form** (same `Field`, `TextInput`, `Textarea`, `Select`, `TagPicker`, `Toggle` as the Settings tab; required fields first; `noValidate` with field-level messages):
    1. **Name** (required, max 80).
    2. **What the circle is for** (required, max 400, with the "n of 400 characters." counter).
    3. **Facilitator** (required) — the picker below.
    4. **Topics** — `TagPicker` with `max=6`, options from `GET /vocabulary` (interests and challenges; closed vocabulary, no free text).
    5. **How people join** — `Open: anyone can join` / `The facilitator approves each request`; default **approval** (the API default).
    6. **Who sees the member list** — `Anyone signed in` / `Members only` / `Only the facilitator`; default **Members only** (the API default). Copy differs from Settings ("Only me", "I approve…") because the admin is often not the facilitator.
    7. **Area** (optional, "Not set") and **Meets** (optional, "Not set") — the coarse `Area` and `MeetingMode` values from `GET /vocabulary`; two columns from `md`.
    8. **Labels (optional)** fieldset, copied verbatim from Settings: Toggle *Faith-centred circle*, help "Shown on the circle. Joining never adds faith to anyone's profile."; when on, **Faith label** (optional, max 40). Toggle *Community circle*, help "For people who share a background. Found by browsing only; never used in suggestions."; when on, **Community label** (optional, max 40, help "For example, Filipino."). Turning a toggle off hides its label field and sends the label as null, so the API's "label needs its tag" rule cannot be tripped from the UI; if the server still returns it, the message is shown on the label field.
    - **Actions**: primary **Create circle** (the one accent on the page) and quiet **Cancel**. On phones both are full width, primary first.
  - **Facilitator picker** (a composition of `Field` + `Button` + `Sheet` + `TextInput` + `Chip`; no new component):
    - Empty: a secondary button **Choose a facilitator**, help "They'll manage who joins and the circle's settings. You can choose yourself."
    - The button opens a `Sheet` titled "Choose a facilitator" (bottom sheet on phones, centred dialog wider). At the top, **Search by name** (focused on open); below, the people from `GET /admin/users`, filtered as you type by a case-insensitive match anywhere in `display_name` (whitespace trimmed). The signed-in admin is pinned first as "Name (you)"; everyone else is alphabetical. Each row is one button (≥ 44 px tall): the name, the stage in muted text, and existing non-participant roles as base chips (as on Admin → *Roles*). No ranking, no "recommended". A polite live region announces "n people match".
    - Choosing a row closes the Sheet, fills the field and returns focus to the field's **Change** button. Escape or the close button leaves the previous choice untouched.
    - Filled: the person's name and stage with a quiet **Change** button, and a consequence note: "Mei will see this circle's Applicants and Settings, and can open the Private: matching fields of its members and applicants. Each view is logged. They won't get a message about this, so let them know." When the admin picks themselves: "You'll facilitate this circle and become a member of it."
    - Sheet states: loading (skeleton rows, "Loading people"); error (`ErrorBanner` "Couldn't load people" with Retry; the rest of the form stays usable); no match ("No one matches "xyz". Check the spelling." with *Clear search*).
  - **Submit**: client checks run first; the first invalid field receives focus. Then `POST /circles`; the button shows busy ("Creating circle…"), Cancel and the picker are disabled, and a second submit is ignored.
  - **Success (201)**: Toast "Circle created. Mei facilitates it." (or "Circle created. You facilitate it."), then `router.replace` to `/circles/{id}` so Back returns to the Circles list, not the form; cached circle lists are refreshed. The admin lands on the circle's *About* tab with *About · Applicants (0) · Settings* (the admin manages every circle). If the admin chose themselves, the facilitator chip from UX-015 shows. The appointed facilitator sees *Applicants* and *Settings* and "You facilitate this" on their next load; no notification is sent.
  - **Cancel / discard**: Cancel or the back link with an untouched form returns to `/circles` at once. With any input, a `ConfirmDialog` asks "Discard this circle?" — "Nothing has been saved yet." — *Discard* / *Keep editing* (focus starts on *Keep editing*).
- **Exits**: leave a circle; withdraw a request; revoke contact sharing; turn directory visibility off; sign out (end persona). Every exit is reachable in at most two taps from the relevant screen. Exception (operator decision 2026-11-21): a facilitator cannot leave a circle they facilitate; handing over facilitation is not built (PRD OQ-04).
- **Recovery paths**:
  - **AI unavailable** → the inline banner "Suggestions are unavailable right now. Filters still work." The filters stay usable, and the Suggest button shows its unavailable state with the reason.
  - **Rate limit** → "You've used 10 suggestions this hour. Try again at 14:20." with the filters still usable.
  - **Failed save** → form input is kept, and the failing field is named.
  - **Assistant failed** → manual tag pickers are pre-opened, and the user's text is kept.
  - **Facilitator tries to leave** (stale page; operator decision 2026-11-21) → the server refuses with "You facilitate this circle, so you can't leave it."; the page reloads the circle so the facilitator chip appears, and the message is shown as a toast, not an error banner.
  - **Create circle refused or failed** (scope addition 2026-11-21): every answer, including the chosen facilitator, stays in the form. 422 → messages on the named fields (`name`, `purpose`, `tags`, `facilitator_id`, `faith_context_label`, `community_label`); anything unmapped → banner. 404 ("We couldn't find that person.") → the message on the Facilitator field with "Choose someone else.", and the people list reloads the next time the picker opens. 403 → banner "Only the admin can create circles. Nothing was saved." with *Back to Circles*. Network or 5xx → banner "Couldn't create the circle. Nothing was saved, and your answers are still here." with Retry. 401 → the existing signed-out handling.

### 3. Visual direction

- **Reference designs**:
  - *Operator concept (2026-11-15)*: **two base colours + one accent**, after the colour-trio posts of an Instagram illustrator the operator named. Examples the operator gave: midnight ink + azure blue + vermillion orange; sky blue + cloud white + scarlet red. The Instagram page was **not viewed** (outside the workspace and behind a login); only the operator's described concept and example trios are used.
  - *Operator ideation*: `/Users/xiongzhilim/Downloads/community-ux-experiments.html` (read 2026-11-15, outside the repo, not copied in).
- **What to borrow**:
  - *Concept*: large calm fields of the two bases, with the accent reserved for **one thing per screen**: the primary action, focus, and "new" markers. Flat colour, generous whitespace, rounded but not bubbly shapes.
  - *Ideation*: J01 role tools kept separate; J04 event stage tabs; J05 one-question-at-a-time onboarding; J06 pending-work queue; J07 icon plus word labels; J08 consequence summaries before consent. Its warm forest-and-cream palette is offered as Palette C.
  - *Tone (operator: warm, community-like)*: copy speaks like a host at a gathering ("Who would you like to meet?") rather than a network ("Grow your network"). First names are used, and nobody is ranked by seniority.
- **What not to copy**:
  - Anything that implies verification or endorsement (no "verified" badges, no follower counts, no "top matches").
  - Faith iconography in the chrome; the faith tag appears only on circles that use it.
  - The ideation file's reviewer and simulation controls.
  - The illustrator's artwork itself; only the palette principle is borrowed.

### 4. System references

- **Canonical source**: `create`, a minimal MVP inventory defined here.
- **Semantic colour roles**: three palettes follow the two-base-plus-accent rule. **Palette A was chosen by the operator on 2026-11-15**; B and C stay in the table only as a record of the options considered. Contrast ratios were computed 2026-11-15 (WCAG 2.x).

  | Role | A · Ink / Azure / Vermillion | B · Sky / Cloud / Scarlet | C · Forest / Cream / Vermillion |
  |------|------------------------------|---------------------------|---------------------------------|
  | `base-1` (structure: nav, headers) | `#16213A` midnight ink | `#BFDDF3` sky | `#24402F` forest |
  | `base-2` (large surfaces, highlights) | `#2B6CB0` azure | `#FDFCF8` cloud | `#F4EDDC` cream |
  | `paper` (page background) | `#FBF8F2` | `#FDFCF8` | `#FBF7EE` |
  | `ink` (body text) | `#16213A` (15.1:1 on paper) | `#1E2A38` (14.2:1) | `#1F3328` (12.6:1) |
  | `muted` (secondary text) | `#5C6270` (5.8:1) | `#5B6472` (5.6:1) | `#5A6B60` (5.3:1) |
  | `accent` (one primary action per view, focus ring) | `#C2410C` vermillion (white text 5.2:1) | `#B91C2C` scarlet (white text 6.4:1) | `#C2410C` vermillion (white text 5.2:1) |
  | `on-base-1` text | `#FFFFFF` (16.0:1) | `#1E2A38` (10.3:1) | `#FFFFFF` (11.4:1) |
  | `line` | `ink @ 12%` | `ink @ 12%` | `ink @ 12%` |
  | `danger` | `#B42318`, always with an icon and words | same as accent, so it **must** have an icon and words | `#B42318`, icon and words |
  | `success` | `#2F6B3F`, icon and words | `#2F6B3F` | `#2F6B3F` |

  Rule: the accent appears on **at most one** filled element per view (the primary action). Errors never rely on colour alone, because in Palette B the accent and danger colours are the same hue.
- **Typography scale**: the system UI sans stack for everything (no web-font request); sizes 13 / 15 (body) / 17 / 20 / 26 / 34 px; line-height 1.5 for body, 1.2 for headings; weights 400 and 600. Minimum text size is 13 px, and only for metadata.
- **Spacing scale**: a 4 px base: 4, 8, 12, 16, 24, 32, 48. Card padding 16; section gap 24; corner radius 10 (cards), 999 (chips), 8 (inputs and buttons).
- **Approved components** (this increment): AppShell (tab bar or rail, plus the role-tools group and the demo marker); Button (primary = accent fill, secondary = base-1 outline, quiet = text); Chip / FilterChip; PersonCard; CircleCard; EventCard; ReasonLine (AI label, reason, cited-field chips); Banner (info, warning, error, unavailable); ConsequenceSummary; StepIndicator; TagPicker; VisibilityToggle (Public / Private: matching); QueueSection; Tabs; EmptyState; Skeleton; ConfirmDialog (destructive actions only).
- **Inventory additions (accepted by the operator 2026-11-19; built by `@frontend.eng`, `ux-review.md` H-009)**: all reuse the approved tokens.
  - **Toast**: a short confirmation in a polite live region (for example the "Request sent" message in UX-006).
  - **Sheet**: a bottom sheet on phones and a centred dialog wider; used for Filters, I was there, report and the matching-fields viewer.
  - **Toggle**: a checkbox-style switch with help text beneath it.
  - **Card**: the plain surface container that the person, circle and event cards and panels sit on.
  - **Field**: a labelled input wrapper carrying help text and the field-level validation message.
- **Variants this increment may add**: PersonCard `suggested`; Button `unavailable` (disabled with visible reason text, not just greyed); Banner `fallback`.
- **Create-circle flow (2026-11-21)**: no new component, variant or token. The facilitator picker is composed from Field, Button, Sheet, TextInput, Chip, Skeleton and EmptyState; the form reuses the Settings-tab fields; confirmation uses Toast and ConfirmDialog.
- **Token mapping target**: CSS custom properties on `:root` (`--color-base-1`, `--color-accent`, …) consumed by the components, plus a Tailwind theme mapping if `@frontend.eng` adopts Tailwind. The palette is switched by a single `data-palette` attribute, so the operator's final choice is a one-line change.

### 5. State matrix

| State | Screen / route | What the user sees | Next useful action |
|-------|----------------|--------------------|--------------------|
| Loading | `/discover` after Suggest | The button reads "Finding people for you…" with a progress note after 5 s ("Still looking. This can take up to 15 seconds"); earlier results and filters stay visible; skeleton cards | Wait, or keep using the filters |
| Empty | `/discover` with no filter matches | "No one matches all these filters yet" plus the active filter chips | Remove a filter; try Suggest |
| Empty | `/discover` for a user with no profile tags | "Add a few interests so suggestions can find good matches" | Go to the profile assistant |
| Populated | `/discover` with suggestions | Up to 10 cards; each AI card has a "Suggested by AI · why:" reason and the shared-field chips; filter results are marked "From your filters" | Ask to connect / Ask to join |
| Validation | `/onboarding/3`, `/me/profile` | Field-level message ("Keep it under 1,500 characters: 1,612 now"); text kept | Edit and retry |
| Error | Any save | Banner naming what failed and that nothing was lost; a retry button | Retry |
| Permission | `/events/[id]` *After the event* when attendance isn't confirmed | "Were you at this event? Enter the code the host shared, or ask the host to confirm." No attendee names are shown | I was there → code or claim |
| Waiting | `/events/[id]` after a claim | "Waiting for the host to confirm. We'll show the list once they do." | Enter a code instead; withdraw the claim |
| Validation | Code entry | "That code didn't work. Check with the host for the current code." / "This event's code has expired." / after 5 tries: "Too many tries. Try again at 15:10, or ask the host to confirm." Input kept | Retry, or send a claim |
| Error | `/events/[id]` after a declined claim | "The host couldn't confirm your attendance." No attendee data | Contact the host via the event page |
| Permission | Unpublished event URL | Not found (no hint that it exists) | Back to Events |
| Populated | `/circles/[id]` as a facilitator (operator decision 2026-11-21) | "You facilitate this circle" chip in place of Join / Ask to join / Withdraw / Leave; member list includes facilitators labelled "· Facilitator"; the count includes them | Open *Applicants* or *Settings* |
| Populated | `/circles/[id]` as the admin, not facilitator, member or applicant (operator decision 2026-11-21, H-011; recorded 2026-11-22) | Muted line "You manage this circle as the admin." in place of Join / Ask to join; no chip; circle cards on lists unchanged | Open *Applicants* or *Settings* |
| Error | `/circles/[id]` leave refused for a facilitator (stale page; 2026-11-21) | Toast "You facilitate this circle, so you can't leave it."; the page reloads with the facilitator chip; no error banner | — |
| Populated | `/circles` as the admin (2026-11-21) | **New circle** (shield icon + word, secondary) in the header; no button for any other role | New circle |
| Permission | `/circles/new` as a non-admin (2026-11-21) | "Only the admin can create circles." No form | Back to Circles |
| Validation | `/circles/new` submit with gaps (2026-11-21) | Field messages: "Give the circle a name." / "Say what the circle is for." / "Choose a facilitator."; focus on the first; input kept | Fix and resubmit |
| Loading | Facilitator picker Sheet (2026-11-21) | Skeleton rows, "Loading people"; the form behind stays intact | Wait; close the Sheet |
| Error | Facilitator picker Sheet, people failed to load (2026-11-21) | "Couldn't load people" with Retry | Retry; close |
| Empty | Facilitator picker search with no match (2026-11-21) | "No one matches "xyz". Check the spelling." | Clear search |
| Running | `/circles/new` after Create circle (2026-11-21) | Button busy "Creating circle…"; Cancel and the picker disabled | Wait |
| Error | `/circles/new` 403 / 404 / 422 / network (2026-11-21) | As in §2 Recovery paths: field message for 422 and 404, banner for 403 and failures; nothing lost | Fix, choose someone else, or retry |
| Success | `/circles/new` → `/circles/{id}` (2026-11-21) | Toast "Circle created. Mei facilitates it."; the new circle page with About · Applicants (0) · Settings | Open Settings or go back to Circles |
| Cancelled | `/circles/new` Cancel with input (2026-11-21) | ConfirmDialog "Discard this circle?" — "Nothing has been saved yet." | Discard / Keep editing |
| Unavailable | Suggest button when AI is down or the user is rate-limited | The button is disabled **with visible reason text**; filters active | Use the filters; retry time shown |
| **Running** (agent) | Suggest; Summarise | Explicit in-progress state; the previous results stay marked as previous | Wait or cancel |
| **Approval-required** (agent) | Profile assistant draft | "Draft, not saved yet" header; every tag editable; `Save these` / `Discard` | Review and accept |
| **Failed** (agent) | Suggest; Summarise | "Suggestions didn't work this time" with fallback filter results / manual tag pickers, text kept | Use the fallback; retry |
| **Partial** (agent) | Suggest after the guardrail dropped items | Shows the remaining items (no count of dropped items is exposed) | Act on what's shown |
| Cancelled | Suggest or Summarise cancelled | Returns to the previous view unchanged | — |

Proposed vs executed: AI suggestions and drafts are **proposals**. Nothing is sent, saved or joined until the user presses the action button, and the UI never words a suggestion as if a request were sent (MN-003, MN-013).

### 6. Responsive behavior

- **Viewports to design and inspect**: 375 × 812 (phone), 768 × 1024 (tablet), 1280 × 800 (laptop).
- **Phone (375)**: bottom tab bar (5 participant tabs; role tools sit under Profile → "Host tools" / "Admin"). Filters collapse into a "Filters (2)" sheet. Single-column cards. **Suggest for me** is a full-width sticky button above the tab bar.
- **Tablet (768)**: bottom tab bar; filters become a horizontal chip row; two-column cards.
- **Laptop (1280)**: left rail with the role-tools group; filters in a left panel beside the results; two to three card columns; the admin queue as a table with a detail panel.
- **Always persistent**: the demo marker, the primary action of the view, error and unavailable banners, and the running state of an AI call. Exception (operator decision 2026-11-17, `ux-review.md` H-007): on Discover when rate-limited, the banner is hidden below `md` (phones) so the reason is not shown twice; the reason line under the sticky Suggest bar stays, and the live region still announces the fallback. Tablet and laptop keep the banner.
- **Create circle (2026-11-21)**:
  - *Phone (375)*: **New circle** wraps under the Circles header lede, left-aligned, not sticky. The form is a single column; Create circle and Cancel are full width at the end of the form (not sticky, so they never cover the Labels fields). The picker is a bottom sheet with the search field pinned at its top and the list scrolling beneath.
  - *Tablet (768)*: the button sits at the header's right; Area/Meets and join/visibility selects in two columns, as in Settings; the picker is a centred dialog.
  - *Laptop (1280)*: same as tablet within the `max-w-3xl` column used by the circle page; the left rail keeps *Circles* current.
- **Long content**: names and tags wrap (never truncated mid-word for tags); reasons aim for about 25 words and are at most 35 (the backend drops a reason over 35 words and never truncates; OQ-B01, updated 2026-11-22); a card grows rather than clipping.

### 7. Acceptance criteria

| ID | Criterion | Story | How it is observed |
|----|-----------|-------|--------------------|
| UX-001 | Onboarding shows at most 4 steps with a step indicator; steps 2 and 3 can be skipped; step 4 opens with "Not listed" selected and a consequence summary | US-023 (AC-016) | Render each step at 375 and 1280 |
| UX-002 | The profile-assistant draft is labelled "Draft, not saved yet"; each tag is editable; each field has a Public / Private: matching toggle whose help text names the admin and own-circle facilitators | US-024 (AC-017, AC-020) | Render the draft state; read the toggle help |
| UX-003 | Discover filters work while Suggest is loading, failed, unavailable or rate-limited | US-005, US-006 (AC-009) | Toggle each state in the prototype or build |
| UX-004 | Every AI suggestion card shows "Suggested by AI" plus a reason; filter-only cards are labelled differently | US-006 (AC-007) | Render populated Discover |
| UX-005 | No suggestion card shows contact details or a field marked Private: matching | US-006 (AC-019, CR-015) | Inspect cards with seeded private fields |
| UX-006 | Sending a request shows "Request sent to Mei. They'll see it in Needs your reply." and the card switches to "Requested · Withdraw" | US-007 | Click Ask to connect |
| UX-007 | Contact sharing shows a consequence summary and the current state for both sides ("You: sharing · Mei: not yet") | US-009 (AC-004) | Render the connection page in each combination |
| UX-008 | The *After the event* tab explains why reconnection is unavailable when attendance is unconfirmed | US-004, US-015 (AC-002) | Render as a registered-but-unconfirmed persona |
| UX-009 | The admin queue lists submitted events with Approve / Reject; reject accepts an optional reason; the decision is visible afterwards | US-013 (AC-006) | Render as admin at 1280 |
| UX-010 | The primary task on Discover (filter → Suggest → Ask to connect) is completable by keyboard only, with a visible focus ring in the accent colour | US-006 | Manual keyboard pass |
| UX-011 | Body text meets 4.5:1 and the accent button text meets 4.5:1 in the chosen palette; targets are ≥ 24 × 24 px | All | Contrast and target spot check |
| UX-012 | "Demo · synthetic data" is visible on every screen at every viewport | US-001 (NFR-009) | Render each route |
| UX-013 | A participant who never registered can tap I was there on a past approved event, and choose a code or a claim; while pending, no attendee names are visible | US-025 (AC-021, AC-022) | Render as an unregistered persona in each state |
| UX-014 | Host tools *Attendance* shows the Claims (Approve/Decline) and Joined by code (Remove) lists, and code Copy/Rotate/Turn off | US-015, US-025 | Render as an organiser at 1280 and 375 |
| UX-015 | (Operator decision 2026-11-21) A facilitator's circle page shows "You facilitate this circle" with no Join / Ask to join / Withdraw / Leave; the member list includes facilitators labelled "· Facilitator" as non-interactive labels; the member count includes facilitators; other members still see Leave | US-011, US-016, US-017 | Render as a facilitator and as a plain member (`ux-review.md` F-023 to F-025) |
| UX-016 | (Operator decision 2026-11-21) A refused leave by a facilitator shows "You facilitate this circle, so you can't leave it." as a toast and reloads the page; no error banner | US-011 | Stale-page check (`ux-review.md` F-026, code reading only) |
| UX-017 | (Scope addition 2026-11-21) **New circle** appears in the Circles header only for the admin, as a secondary button with the shield icon and the word; participants, organisers and facilitators see nothing in its place; `/circles/new` as a non-admin shows "Only the admin can create circles." without the form | PRD FR-010; PRD Assumption (OQ-04 default) | Render `/circles` and `/circles/new` as the admin and as a participant at 375 and 1280 |
| UX-018 | (2026-11-21) The create form offers name, purpose, Facilitator, Topics (closed vocabulary, up to 6), How people join (default approval), Who sees the member list (default Members only), Area, Meets and the two label toggles with the Settings help text verbatim; a label field shows only while its toggle is on | FR-010, FR-011; OQ-04 default | Render the form; compare toggle help with the Settings tab |
| UX-019 | (2026-11-21) The facilitator picker searches the `GET /admin/users` list by name as you type, pins the admin first as "(you)", shows name, stage and existing roles without ranking, and is fully keyboard-operable (open, search, choose, Escape, focus returns to the field) | FR-010; OQ-04 default | Keyboard pass at 1280; render the Sheet at 375 in loading, error and no-match states |
| UX-020 | (2026-11-21) Once chosen, the field shows the person with Change and the consequence note naming Applicants, Settings, logged Private: matching access and "They won't get a message" | FR-010; MD-022 | Render with another person and with the admin chosen |
| UX-021 | (2026-11-21) Submitting without name, purpose or facilitator shows field messages and focuses the first; 422 and 404 land on the named field; 403 and failures show a banner; in every case the input is kept | FR-010 | Submit empty; force 403, 404, 422 and a network error in the mock client |
| UX-022 | (2026-11-21) While creating, the button shows "Creating circle…" and a second submit is ignored; on success a toast names the facilitator and the page replaces itself with the new circle, showing About · Applicants (0) · Settings; (2026-11-22, H-011) if the admin chose someone else, the action row shows "You manage this circle as the admin." with no Join / Ask to join; Back goes to the Circles list | FR-010 | Create as the admin, once choosing another person and once choosing themselves |
| UX-023 | (2026-11-21) Cancel with an untouched form leaves at once; with input it asks "Discard this circle?" with focus on Keep editing | FR-010 | Cancel in both cases |

### 8. Prototype (when the surface is new)

- **Hardest screen**: **Discover with AI suggestions**, chosen by the operator. It combines filters, a model call of up to 15 s, grounded reasons, a fallback path, a rate limit and the first social action, and it must make clear which results came from the AI and which from filters.
- **Path**: `project-context/1.define/prototypes/discover.html`. A static, self-contained page with synthetic data and no network calls. It has a palette switcher (A/B/C) and a reviewer state switcher (populated, loading, AI unavailable, rate-limited, empty).
- **Render check (2026-11-15, Playwright, Chromium)**: 1280 × 800 for the loading and AI-populated states, and 375 × 812 for the initial state. Screenshots are in `.playwright-mcp/discover-1280-ai2.png` and `discover-375.png` (local, not committed). The check found and fixed four ungrounded sample reasons (for example "raised two seed rounds", which is not a profile field), so every sample reason now cites only fields shown on the card.
- **Known prototype gaps** (the spec in §6 still applies): on phones the filters are shown expanded rather than collapsed into a "Filters (n)" sheet; the Suggest button is not sticky; tablet (768) was not rendered. Keyboard and contrast were not tested in the prototype; the `ux-review.md` gate covers them in Build.

### 9. Visual uplift (revision 2026-11-29)

Visual-only. No API, data, route or permission change, and no new requirement. Where this section conflicts with §3 to §6, **this section wins once it is approved**. Out of scope: Discover "One at a time", the Connections journal, event categories, uploaded covers, resources and Editor's pick (they need the PRD first). Those screens receive the new colours and type only.

Basis: the operator's prototype picks of 2026-11-29 (branch `prototype/visual-uplift`, not merged): Events list A, Event detail D, Circles list 1, circle page 2/3, Palette C, Fraunces, generated covers.

#### 9.1 Tokens

Palette C replaces Palette A. Ratios were computed on 2026-11-29 (WCAG 2.x); the last three rows fix failures found in the prototype.

| Role | Value | Measured |
|------|-------|----------|
| `base-1` (nav, demo bar, structure, current-tab icon, AI card edge) | `#24402F` | white on it 11.4:1 |
| `base-2` (cream surfaces only; **never text, icon or border**, 1.15:1 on surface) | `#F4EDDC` | `muted` on it 4.85:1 |
| `paper` / `surface` | `#FBF7EE` / `#FFFDF8` | — |
| `ink` | `#1F3328` | 12.6:1 on paper |
| `muted` | `#5A6B60` | 5.3:1 paper, 5.6:1 surface, 4.85:1 tint |
| `accent` / `on-accent` | `#C2410C` / white | 5.2:1 |
| `tint` | `base-1` 8% on surface | — |
| `line` | `ink` at 12% | decorative only |
| `line-strong` (input and button edges) | `ink` at **56%** | 3.42:1 surface, 3.28:1 base-2 (the prototype's 48% was 2.78:1) |
| Focus ring on `base-1` | `base-2` cream | 9.7:1 (the accent ring is 2.19:1 on forest). **Accent ring everywhere else**; refines UX-010 |
| `danger`, `success`, `warn-*` | unchanged | 6.5:1, 6.3:1, 12.4:1 |

- **Status chips**: good `#1F4A2C` on `#E3EFE4` (8.6:1), wait `#5C3D00` on `#FDF0D5` (8.8:1), stop `#8A2C0B` on `#FBE4DC` (7.1:1), quiet = outline. Every chip has an icon and words.
- **Radii**: `card-lg` 20 px (event, circle and registration cards), `cover` 14 px. Other radii are unchanged.
- **Type**: **Fraunces** (variable, OFL) for H1, card titles and cover lettering; the system sans for everything else. The font file is **self-hosted in the repo** (no web-font request at build or run time, so the CSP `font-src 'self'` holds). H1 30 px, 38 px from 1024. Card titles 20 px. Weight 600. Fallback Georgia.

#### 9.2 Generated cover (new component `Cover`)

- Deterministic from the record id: one of four tones (forest, cream, brick, ochre) and one of four abstract motifs (rings, doorways, hills, sun). No image, upload or network request. Decorative: `aria-hidden`, and it carries no information that is not also in text.
- **Tone and motif carry no meaning.** They come from the id, never from the title, the faith tag or the community tag. This departs from the prototype, which guessed a category from title keywords ("Faith & work") and coloured circles by faith tag. That would label events by guess and give faith a visual code in the chrome (§3 "What not to copy"). No category pill is shown until a real field exists.
- Lettering: initials on cards; the date (month and day) on an event hero; initials on a circle hero. Motifs render at no more than 25% opacity, so lettering stays at least 4.5:1 even where it overlaps (worst case 4.7:1; the prototype's 55% fell to 3.1:1).
- Cancelled: greyscale cover, with the words on the status chip (not colour alone).

#### 9.3 Events list (`/events`)

- Header, then the existing **Coming up / Past** tabs restyled as a segmented pill. They stay `role="tab"`, so keyboard behaviour is unchanged. Organisers keep *New event*.
- A list grouped by day: the day heading ("Today", "Tomorrow", otherwise "1 December") and the weekday, on a dotted rail. Coming up is soonest first; Past is most recent first. The year shows when it is not the current one.
- The card: time range, title (the link; the whole card is clickable), place, price, status chips; cover on the right, 80 px on phones and 112 px from 768. Place and title wrap and are never truncated. One column, at most 768 px wide.
- Host tools keeps the plain `EventCard`.

#### 9.4 Event page (`/events/[id]`)

- **Hero**: full-bleed cover with a *← Events* pill. Height 180 px on phones and 260 px from 768, so the title and the date are on the first screen. (The prototype used 56vh, which pushed them below the fold.)
- **Title once**, as the H1 on paper beneath the hero; the hero shows the date only.
- **Header block**: H1, status chips, *Host tools* link, date tile, venue tile, **Registration card**.
- **Registration card**: one status line, one button, and the price line. The button moves to and focuses the right stage tab; it never registers by itself, because the consequence summary (J08) must come first. Labels: "Go to registration" (not registered), "Manage my registration" (registered), "Confirm my attendance" (ended, unconfirmed or declined), "See where it stands" (claimed), "Reconnect with people" (confirmed and ended). Cancelled: no button. It is primary while its tab is closed and secondary once that tab is open, so there is one accent per view.
- **Stage tabs** are unchanged: Details · Going · After the event. *Details* drops the date, place, price and host lines now in the header.
- **At a glance** (hosted by, price, includes, capacity, circle): a left column from 1024 px beside header and tabs, which fills the prototype's empty column; below the tabs on smaller screens.

#### 9.5 Circles (`/circles`, `/circles/[id]`)

- **List**: poster cards. A 16:9 cover on top with initials; everything on the card today stays, including labels, reasons and actions. The same filters and *New circle* rule (UX-017). In Discover, circle cards keep the compact cover tile, so suggestion reasons stay above the fold.
- **Page**: hero (as §9.4) and title once; purpose, area and admission tiles; a **Membership card** that holds the *existing* action row (Join / Ask to join / Withdraw / Leave, the facilitator chip, or the admin line) — the same controls and copy, in one place and not duplicated in About. Facilitators and the admin keep About · Applicants · Settings. *About* keeps Members and Gatherings. Left column from 1024 px: Facilitated by, Topics, Size.

#### 9.6 States and responsive behaviour

- Loading, empty, error, permission and not-found content is unchanged (§5). Skeletons match the timeline and poster shapes.
- Motion: the only movement is scrolling to a stage tab, instant under `prefers-reduced-motion`. Focus moves to the tab panel.
- Viewports as in §6. The poster grid is one column at 375, two at 768 and three at 1280.

#### 9.7 Acceptance criteria

| ID | Criterion | Story | How it is observed |
|----|-----------|-------|--------------------|
| UX-024 | Every screen uses Palette C; text is ≥ 4.5:1, and control edges and focus rings are ≥ 3:1, including the focus ring on the forest nav | All | axe at 375/768/1280; computed-style checks |
| UX-025 | Fraunces loads from this origin only; no request leaves the origin for a font or cover | All | Network check under the production CSP |
| UX-026 | A record's cover is the same on every screen and reload, is hidden from assistive tech, and does not depend on title, faith tag or community tag | US-011, US-012, US-017 | Compare list and page; change the tags |
| UX-027 | `/events` groups by day in the stated order; each card has its time, title, place, price and status; nothing is truncated at 375 | US-014 | Render both tabs with a long title |
| UX-028 | On the event page the title appears once, and the H1 and date tile are within the first screen at 375 × 812 and 1280 × 800 | US-014 | Bounding boxes |
| UX-029 | The Registration card shows the right label per state, opens and focuses its tab, never registers directly, and at most one accent fill is visible | US-014, US-015, US-025 | Exercise every state |
| UX-030 | Circle cards show a cover and lose no content or action; UX-015 to UX-017 still hold | US-011, US-016 | Existing suites plus render |
| UX-031 | On the circle page the membership action appears exactly once, with unchanged copy and outcomes | US-011, US-016 | Existing suites plus render |
| UX-032 | No horizontal scroll at 375 px on any restyled route | All | `scrollWidth` check |

### 10. Relationship journal and Remove connection (PRD v1.3 slice 1, 2026-11-29)

Covers US-026 to US-030. AI prep (US-031) is **not** here; it gets its own revision before slice 4, and nothing in slice 1 may hint at it. Where this section conflicts with §2 *Connections* it wins once approved. Basis: the operator's variant 3 ("Relationship journal"), with three operator answers of 2026-11-29 that change it: notes live on each person's page, notes are dated entries with a Save button, and the reflection and export sit below the chapters.

#### 10.1 What changes from the prototype, and why

| Prototype | Now | Reason |
|-----------|-----|--------|
| Notes in full on the list | Counts on the list, notes on the person's page | Operator; length and needless decryption |
| Two boxes that autosave on the device | Dated notes with Save, on the server | Operator; SAD §4 |
| "Only you see it. Nothing on this page is shared." | Wording in §10.4 | Untrue: contact details on the same page are shared |
| Timeline says "Reported by Lily" | Own check-ins only | MD-028; another person's check-in is not the author's to show |
| Export includes contact details and prep cards | Neither | MD-030 |
| "In the real app this could be AI-drafted" | Removed | Not in slice 1 |

#### 10.2 Connections list (`/connections`)

Order: **Needs your reply** → **Waiting on them** (both unchanged) → **Connected**, as chapters → **Past connections** → **Who you enjoy meeting** → **Your journal file** (export) → **Blocked** (unchanged). A section with nothing in it is left out, except Connected, which keeps its empty state.

- **Chapter**: round `Cover` (decorative, from the person's id), "Connected 5 days" in meta text, the name as H3 and the link to the page, then a short timeline: connected date; contact sharing ("Contact details: you sharing · Lily not yet"); own first and second check-in ("First check-in: you met" / "you didn't meet" / "not reported by you yet"). Then "3 notes · 2 open items", left out when both are zero, and two secondary actions: **Prepare** and **Write a note**. They go to the page and move focus to the card or to the note box. Note text never appears on the list.
- **Nudge** (prototype idea, kept): 14 days after connecting, with no own first check-in, one muted line "How did it go with Lily? Add your first check-in." It stops once reported.
- **Past connections**: "People you're no longer connected with. Your notes are read-only. Delete them whenever you like." Each entry has the name, "Connected 24 Nov 2026, ended 2 Dec 2026", and its notes and items behind a *Show notes (3)* disclosure, each with **Delete**, plus **Delete all my notes about Lily**. No profile, link, photo, check-ins, Prepare or editing. The entry goes when its last note does. It never says who ended the connection.

#### 10.3 Person page (`/connections/[id]`)

- **Order on phones**: back link → H1 "You and Lily" and connected date → **Prepare** → **Your notes** → **Open items** → person card → contact sharing → catch-up check-ins → **End this connection**. From 1024 px: Prepare, notes and items in the wider left column; person card, sharing and check-ins on the right; End this connection last, full width.
- **One accent**: *Save note* is the only primary button; *Share my contact details* becomes secondary. Copy and behaviour of sharing and check-ins are unchanged.
- **Prepare** (template card, US-028): a secondary button "Prepare for our next meet-up" that expands a card in place and moves focus to its heading, "Before you meet Lily". Sections:
  - *Last time*: own latest check-in ("You met, and rated it 4 of 5"), or "You connected on 24 November. You haven't reported a meet-up yet."
  - *From your note*: up to 3 newest notes as quotes with their dates, each cut at 220 characters with *Read in full* leading to the note.
  - *Open items*: up to 5, as text, with "and 3 more below".
  - *Questions you could ask*: at most 4, from fixed patterns over open items and public challenges or looking-for, ending with "What would make the next month a good one for you?" A question built on an open item sits under *From your open items*, so it stays marked as the author's own.
  - *Footer*: "Put together from your notes, your check-ins and what Lily shows on this page." There is no AI label, because there is no AI.
  - With nothing written: *Last time*, the fixed question and "Nothing noted yet. Write a line after you meet."
- **Your notes**: lock icon, H2, the privacy text (§10.4), one box labelled "What do you want to remember?", a counter that shows from 3,500 characters, and **Save note**, disabled while empty. Notes follow, newest first, each with its date ("edited 4 Nov" when changed) and **Edit** and **Delete**. Ten show at first; *Show older notes* adds ten. Edit turns the note into the same box with *Save changes* and *Cancel*. Line breaks are kept; text is never rendered as HTML or Markdown.
- **Open items**: a checklist with **Add** (Enter adds). Done items move below, struck through **and** labelled "Done", with *Undo* by unticking. Each has Edit and Delete.
- **Delete**: a `ConfirmDialog` for a note ("Delete this note? It can't be brought back.") and for *Delete all*. An item is deleted at once, with a toast that offers no undo, so its button reads "Delete" and not "Remove".
- **Unsaved text**: in-app links ask "Leave without saving this note?" (*Keep writing* focused / *Leave*); closing the tab uses the browser's own warning. Nothing is kept in device storage.
- **Blocked by the reader**: in place of notes, items and Prepare: "You blocked Lily, so your notes about them are hidden. Unblock to see them again." with a link to *Blocked*. **If the other person blocked the reader, the journal looks exactly as before.**

#### 10.4 Words that must be exact

- **Privacy text** (operator, SAD §8): "Only you can see this in the app. Notes are encrypted before they're stored. The people who run the service hold the key, so please don't write anything here you must keep secret." It is always visible above the note box, never behind a tooltip.
- **Never used in matching**: second line, "Never used for matching or suggestions." (MN-018).
- **Do not use**: "private" on its own, "nobody can read", "never shared with the admin", "secure".

#### 10.5 End this connection (US-027)

A quiet danger button at the page end, **End this connection**. It opens a `ConfirmDialog` titled "End your connection with Lily?", focus on *Keep connection*:

- "Your 3 notes and 3 items about Lily, done ones included, will be deleted." (left out when there are none)
- "Contact sharing ends both ways. Details already seen can't be unseen."
- "Your check-in rating and dates are deleted too."
- "Lily won't get a message, but you'll no longer be in their connections. Anything they wrote for themselves stays with them."
- "This can't be undone. You can send a new request later."

Buttons: **End connection** (danger) and **Keep connection**. While running: "Ending…", both disabled. Success: toast "You and Lily are no longer connected." and `router.replace('/connections')`, focus on the H1. Failure: banner in the dialog, "Couldn't end the connection. Nothing changed." with Retry. The word *Remove* is not used for people.

#### 10.6 Who you enjoy meeting, and export

- **Reflection** (US-029): cream panel; four figures (check-ins you reported, times you met, your average rating, open items) and one sentence, "People you rated 4 or 5 most often care about Social impact and Sustainability." Meta line: "From your own check-ins and notes. Only you can see it. It changes nothing about who you're shown." No ranking of people, no names. With no ratings: "Rate a check-in to start seeing patterns here." and no figures.
- **Export** (US-030): button "Export my journal" opens a `Sheet`. *In the file*: your notes, open items and check-ins, with names and dates, including past connections. *Not in the file*: contact details, anything others keep private, their check-ins or ratings, anyone you've blocked. Warning banner: "This file holds your notes about other people, and it isn't encrypted. Keep it somewhere safe." Checkbox "I understand" enables **Download Markdown** and **Download JSON**. Running: "Preparing your file…". Failure: banner with Retry, "Nothing was downloaded." Empty journal: "There's nothing to export yet." and no buttons.

#### 10.7 States

| State | Where | What the user sees | Next action |
|-------|-------|--------------------|-------------|
| Loading | Person page, notes | Skeleton lines labelled "Loading your notes"; the rest of the page is usable | Wait |
| Empty | Your notes / Open items | "Nothing here yet. Two lines after you meet is plenty." / "Nothing to follow up." | Write; add |
| Running | Save, add, delete | The button is busy; a second press is ignored | Wait |
| Success | Save note | Toast "Note saved."; box cleared; the note is first in the list; focus returns to the box | Write another |
| Validation | Note over 4,000 | "Keep it under 4,000 characters: 4,112 now." Text kept, Save disabled | Shorten |
| Validation | 51st open item, 200th note, item over 280 | "You have 50 open items with Lily. Finish or delete one first." / "You've reached 200 notes about Lily. Delete one to add another." / "Keep it under 280 characters." Text kept | Delete or shorten |
| Error | Save or delete fails | "Couldn't save your note. Your text is still here." with Retry | Retry |
| Error | One note can't be decrypted | In its place: "This note can't be opened." with its date and Delete | Delete |
| Error | Journal store unavailable | Banner in the notes section only; sharing and check-ins work | Retry |
| Conflict | The other person ended the connection while writing | "You're no longer connected with Lily, so this can't be saved. Copy your text if you need it." The text stays selectable | Copy; back to Connections |
| Permission | Anyone else's note or an ended id | Not found, no hint it exists | Back to Connections |
| Blocked by me | Notes area | §10.3 text | Unblock |

#### 10.8 Responsive and accessibility

- Viewports as §6. Single column to 1023 px; the `max-w-3xl` page widens to `max-w-5xl` for the two columns. No horizontal scroll at 375. Save is not sticky, so it never covers the tab bar.
- Headings: H1, then H2 per section, H3 per note date. Note Edit and Delete have names that include the date ("Delete note from 3 November"). Counter and toasts use a polite live region; the counter speaks only from 3,900.
- Prepare uses `aria-expanded` and `aria-controls`; dialogs trap and return focus. All targets ≥ 24 px, main actions ≥ 44 px. Chinese and mixed text wrap anywhere; the box and notes set `dir="auto"`.

#### 10.9 Components

Reuse: Card, Field, Textarea, Button, ConfirmDialog, Sheet, Banner, Toast, EmptyState, Skeleton, Cover, QueueSection. **New (two)**: `NoteEntry` (dated text with actions) and `Chapter` (timeline card). No new token; the dotted rail is the one built for the Events list (§9.3).

#### 10.10 Acceptance criteria

| ID | Criterion | Story | How it is observed |
|----|-----------|-------|--------------------|
| UX-033 | The privacy text of §10.4 is visible, word for word, without interaction, wherever notes can be written | US-026 AC6 | Render at 375 and 1280 |
| UX-034 | Saving, editing and deleting a note or item updates the list in place; a failed save keeps the text and says so | US-026 AC1, AC4 | Force a 500 and a network error |
| UX-035 | Limits show their message before and after the server refuses, with text kept | US-026 AC5 | 4,001 characters; 51st item; 281 characters |
| UX-036 | No note text appears on `/connections` outside an opened Past connections entry, in a URL, or in device storage | US-026 | DOM, address and storage check |
| UX-037 | The Connections order is §10.2; "Needs your reply" is always first | US-026, US-029 | Render with every section present |
| UX-038 | The prep card works with AI off and with nothing written, quotes are dated and marked "From your note", and it shows nothing from the other person's check-ins | US-028 | Persona whose pair-mate reported and who did not |
| UX-039 | The end dialog lists the true counts and consequences; Cancel changes nothing; focus starts on Keep connection | US-027 AC1 | Render with and without notes |
| UX-040 | After ending, the remover sees no trace; the other person sees the Past entry (or nothing), read-only, never saying who ended it | US-027 AC2, AC3 | Both personas |
| UX-041 | Blocking hides notes with the §10.3 text and unblocking restores them; being blocked changes nothing in the journal | US-027 AC5, AC6 | Both personas, before-and-after DOM compare |
| UX-042 | The reflection names and ranks no one, and shows the empty wording with no ratings | US-029 | Render both |
| UX-043 | Export cannot start before the warning is ticked; the listed contents match the file | US-030 AC1 to AC3 | Compare the file with the sheet |
| UX-044 | Writing, editing, deleting, Prepare, ending and export are keyboard-only completable, focus lands as specified, and axe reports no serious issue | All | Keyboard pass; axe at 375/768/1280 |
| UX-045 | At most one accent-filled button is visible on the person page | US-026 | Computed style check in each state |
| UX-046 | Leaving with unsaved text asks first | US-026 | In-app link and tab close |

#### 10.11 Prototype

`project-context/1.define/prototypes/journal.html`: static, synthetic, no network or storage; the person page (the hardest screen) and the list, with a reviewer state switcher (populated, empty, save failed, prep open, end dialog, blocked, past connections). Rendered 2026-11-29 (Playwright, Chromium) in ten states at 375, 768 and 1280: no horizontal scroll, at most one accent button, the privacy text present wherever notes can be written, dialog focus on *Keep connection*. Fixed while rendering: dialog focus, the item count (done items are deleted too), a missing gap and cramped item rows on phones. **Not checked**: full keyboard pass, axe, screen reader, the export sheet (specified, not drawn). Emoji lock stands in for the line icon.

### 11. Catch-up log (revision 2026-11-29, slice 1)

Operator request: "it should just be a +log / add catch up button". Replaces *Did you catch up?* and its two fixed forms. Where this section conflicts with §10 it wins once approved. The word in the UI is **catch-up** everywhere; "check-in" goes.

#### 11.1 Section on the person page

Same place as today (after contact sharing). H2 **Catch-ups**. Line under it: "Only you can see your log. It only counts towards anonymous totals. No conversation details are asked for." *(Today's copy minus "optional, self-reported", plus who sees it.)*

- **Closed**: a secondary button **+ Log a catch-up** (plus icon; the name is "Log a catch-up"), `aria-expanded`. No form, no dates.
- **Open**: the form appears below the button and focus moves to the date.
  1. **When did you meet?** One date, today by default, none later than today.
  2. **How useful was it?** (optional), 1 to 5.
  3. **Save catch-up** (secondary, so *Save note* stays the one accent) and *Cancel*.
- **Saved**: toast "Catch-up saved.", the form closes, the entry is first in the list by date, and focus returns to *Log a catch-up*.
- **List**: newest first, each "15 November · 4 of 5" or "15 November", with **Edit** (the same form in place) and **Delete** (a `ConfirmDialog`: "Delete this catch-up? It can't be brought back."). Five show, then *Show older catch-ups*, five at a time. An entry with no date (copied from before) reads "Date not recorded".
- **After a save**, one quiet line under the list: "Want to note something down?" with a link to the note box. It shows once, and stores nothing.

#### 11.2 Where else it shows

| Place | Was | Now |
|-------|-----|-----|
| Chapter (§10.2) | Two lines, "First check-in: …" and "Second check-in: …" | One line: "Last catch-up: 15 Nov" / "No catch-up logged yet" |
| Nudge (§10.2) | "Add your first check-in." | "How did it go with Lily? Log your first catch-up." Same 14 days; it stops after the first entry |
| Prep, *Last time* (§10.3) | "You met, and rated it 4 of 5" | "You met on 15 November, and rated it 4 of 5." / "You connected on 12 November. You haven't logged a catch-up yet." |
| Prep footer | "your check-ins" | "your catch-ups" |
| End dialog (§10.5) | "Your check-in rating and dates are deleted too." | "Your catch-up dates and ratings are deleted too." |
| Reflection (§10.6) | "Check-ins you reported" / "Rate a check-in…" / "From your own check-ins and notes…" | three figures (catch-ups you logged, your average rating, open items), because "times you met" would repeat the first / "Rate a catch-up to start seeing patterns here." / "From your own catch-ups and notes…" |
| Export sheet (§10.6) | "check-ins", "their check-ins or ratings" | "catch-ups", "their catch-ups or ratings" |

#### 11.3 States

| State | What the user sees | Next action |
|-------|--------------------|-------------|
| Empty | "Nothing logged yet." | Log a catch-up |
| Running | Button busy; a second press is ignored | Wait |
| Same date twice | "You've already logged a catch-up on 15 November. Edit that one instead." Answers kept | Edit, or another date |
| Future date | "Choose today or an earlier date." | Change it |
| 100 entries | "You've reached 100 catch-ups with Lily. Delete one to add another." | Delete |
| Save or delete fails | "Couldn't save your catch-up. Your answers are still here." / "Couldn't delete your catch-up. Nothing changed." with Retry | Retry |
| Connection ended meanwhile | "You're no longer connected with Lily, so this can't be saved." | Back to Connections |
| Blocked by me | Unchanged from today: the log stays (it holds no notes) | – |

Leaving with the form open and an answer changed asks "Leave without saving this catch-up?" (§10.3 rule). Viewports, targets and focus rules as §10.8. New component: none.

#### 11.4 Acceptance criteria

| ID | Criterion | Story |
|----|-----------|-------|
| UX-047 | With nothing logged, the section shows one button and no form field; the questions appear only after it is pressed | US-021 |
| UX-048 | A third and later catch-up can be logged; edit and delete work in place; focus lands as in §11.1 | US-021 AC2 |
| UX-049 | Same date, future date, limit, failure and ended states show their text with answers kept | US-021 AC2, AC3 |
| UX-050 | Nothing on any screen changes for A when B logs, edits or deletes (before-and-after DOM compare) | US-021 AC5 |
| UX-051 | The chapter, nudge, prep, end dialog, reflection and export use the wording of §11.2; "check-in" appears nowhere on these screens (the event check-in code is separate) | US-021, US-028 to US-030 |
| UX-052 | Keyboard-only and axe at 375, 768 and 1280; at most one accent-filled button with the form open | All |

### 12. Discover "One at a time" (PRD v1.3 slice 2, 2026-11-30)

US-040, FR-041, MD-039, MN-024, AC-042. Basis: the operator's variant 3 on `prototype/visual-uplift` (code and screenshots `discover-3b-*`; a reference, not code to copy). Apart from the avatar (§12.8), no API, data, route or permission change is expected: it uses `GET /discover`, `POST /suggestions` and `GET /events?when=upcoming`. Where this section conflicts with §2 *Discover* it wins once approved.

#### 12.1 What changes from the prototype, and why

| Prototype | Now | Reason |
|-----------|-----|--------|
| The person appears twice: the letter, then a full card inside it | One card | Repetition; on a phone the action fell below two screens |
| Suggest replaces everyone, so Circles showed 0 | Suggested ones move to the front; everyone else stays after them | MD-039 |
| Next wraps round for ever | The cards end, with a clear next step | US-040 AC6 |
| *Not now* and *Next* did the same thing | *Next* moves on; *Not now* also takes the card out of this visit | Otherwise one of them is noise |
| ← / → work anywhere on the page | Buttons only | Clashes with screen readers and scrolling |
| Hover tooltip | A small button that opens the explanation in place | Touch and keyboard, US-040 AC3 |
| "Why we thought of you" | "Suggested by AI · why:" as today (UX-004) | Nobody "thought of" anyone |
| Cover tone for circles | Generated from the id only | §9: covers carry no meaning |
| Striped edge, italic lead, centred page | Dropped | Not in the approved tokens; the page keeps its left alignment |

**Operator choices, 2026-11-30**: the calm introduction (option A of `prototypes/discover-one-at-a-time.html`), the rows behind *See everyone*, Discover opens on One at a time, avatars in the demo.

#### 12.2 Switching

- A pill switch under the page header, **One at a time** / **List**. **One at a time is the default** on every visit (operator); the choice is not stored. Switching keeps the filters, the suggestions and any running request, and calls nothing.
- Filters keep their place: sheet on phones, row on tablets, side panel on laptops. Changing one goes back to the first card.
- Suggest, its running state, fallbacks and banners are exactly those of §5 in both views, with the same one accent.

#### 12.3 The card

- **Line above**: "Suggested by AI · you decide who to contact", "From your filters" or "From the events list · not from AI". Then "2 of 9".
- **Person and circle**, as a short letter: a 96 px round image beside "Meet Felix" (H2; a circle has its name), the summary or purpose as the lead in the display face, then one or two plain sentences, the AI reason if there is one, and the action. The ⋮ menu (Block, Report) is at the top right.
- **The sentences** are built by code from fixed patterns over the fields the list card already shows, so nothing new is said and no model writes them: stage, industry and area; looking for; interests and challenges; meeting; faith context, and circle labels, only when public and as labels. A field that is empty or private leaves its clause out, and with nothing left the sentence goes. Always "they", never a guessed pronoun. Every field the list card shows appears in the letter.
- **Event**: date tile, title as H2, time, place, price, status chips and **See event** (a link to its page). No registering from the card.
- **Under the card**: **Previous**, **Not now**, **Next**. Helper: "Not now only moves on. Nobody is told, and nothing is saved."
- **Order**: suggested people and circles in the order the suggestions came, then other people, then other circles, both in the list's order, then events by date. Suggest never moves an event.
- **After an action** (asked, joined) the card stays, with its new state. **After blocking**, the next card shows and the person leaves the rows.

#### 12.4 Not now, the end, and the rows

- **Not now** removes the card from Previous / Next for this visit and shows the next one. In its row it stays, marked "Not now" in words, and choosing it brings it back. Leaving Discover, reloading or signing out forgets it. Nothing is sent or stored, and it changes no later order or suggestion.
- **End card**: "That's everyone for now." with **Start again**, **Back to the list** and, if any, **Bring back 2 you set aside**. Next is not shown there; Previous is.
- **See everyone (9)** under the card opens the rows in place (`aria-expanded`), closed at first: **People**, **Circles**, **Events**, each with its count, an "About people" button and chips (image, name, "Suggested by AI" in words for assistive tech). The current chip has `aria-current`. A row scrolls inside itself on phones and wraps from tablets up. *Show people* / *Show circles* hide their row. Events row note: "Filters don't apply to events."
- Explanations: People "One to one. Ask to connect; nothing is shared until you both agree." Circles "Small groups that keep meeting. Join or ask to join." Events "Gatherings the admin has approved. Registering isn't a booking."

#### 12.5 States

| State | What the person sees | Next action |
|-------|----------------------|-------------|
| Loading | One skeleton card, labelled "Loading people and circles" | Wait |
| No people or circles match | "No one matches all these filters yet", then the events, if any | Clear all filters; browse events |
| Nothing at all | "No one is listed yet" | Back to the list |
| People and circles fail | The §5 banner in place of the card; events still work | Try again |
| Events fail | "We couldn't load events." in the Events row only | Try again |
| Suggest running | The card stays usable; §5 banner and Cancel | Wait or keep browsing |
| Suggestions ready | Back to the first suggested card; announced | Read |
| AI unavailable, limited, timed out | §5 texts; browsing unchanged (MC-005) | Keep browsing |
| Action fails | The card's own message, as in the list | Retry |

#### 12.6 Responsive and accessibility

- Viewports as §6. The letter is at most 42 rem wide. On phones the image, the name and the lead are on the first screen at 375 × 812; the action follows the text and can be below it for a long letter. Previous, Not now and Next are ≥ 44 px and never under the Suggest bar or the tab bar.
- Moving focuses the new card's H2; a polite region says "Felix, 2 of 9". The card itself is not a live region. The switch is a tab list with the existing keys. No swipe gestures, no automatic advance.
- *About people* buttons use `aria-expanded` and `aria-controls`. Chips are buttons. No motion beyond the existing tokens.

#### 12.7 Components

Reuse: PersonCard, CircleCard, ReasonLine, Cover, Tabs (pill), Chip, Button, EmptyState, SkeletonCards, FactTile. **New (two)**: `Avatar` (an image, or the generated cover with initials) and `IntroCard`, the letter, sharing its actions and menus with the list, so that a rule changed in one changes in both.

#### 12.8 Avatars in this slice (proposed)

The operator asked to use the generated avatars in the demo. Slice 3 (US-034) owns avatars; this slice would take its data part only: an `avatar` number on the user (null by default), returned on person cards, set by the seed, and by the migration for the demo people already in a database, in a fixed arbitrary order that ignores every profile field (OQ-13, MN-025), and small WebP copies in the app. The picker stays in slice 3, so until then only seed personas have one. Discover shows "Avatars are AI-generated illustrations." once, under the letter. The operator confirmed the licence on 2026-11-30 (OQ-13).

#### 12.9 Acceptance criteria

| ID | Criterion | Story |
|----|-----------|-------|
| UX-053 | One press each way between List and One at a time; filters, suggestions and a running request survive; nothing is requested by switching except the events list | US-040 AC1 |
| UX-054 | Without Suggest, cards follow the list's order, then events by date. After Suggest, suggested ones are first and labelled, nobody is lost, and events keep their order | US-040 AC2, AC4 |
| UX-055 | Every letter shows exactly the fields the list card shows for the same person or circle, with empty and private ones left out; blocked and unlisted people never appear | US-040 AC7 |
| UX-056 | *Not now* sends nothing and stores nothing (network and storage check); a reload shows the card again in the same place | US-040 AC5 |
| UX-057 | The cards end; Start again, Back to the list and Bring back work | US-040 AC6 |
| UX-058 | Each row's explanation opens and closes by keyboard and touch | US-040 AC3 |
| UX-059 | Every state of §12.5 shows its text, and browsing works with AI unavailable | US-040 AC6 |
| UX-060 | Keyboard only: switch, move, set aside, bring back, ask to connect; focus lands on the card's H2 each time | All |
| UX-061 | axe at 375, 768 and 1280: no serious issue; no horizontal page scroll; at most one accent-filled button | All |
| UX-062 | The list view is unchanged: its existing tests pass once they switch to it | – |
| UX-063 | An avatar shows only for someone who has one, otherwise the generated cover with initials; its alt text is empty beside the name; it is never read from a name, stage, faith or any other field | US-034 AC4 |

### 13. Discover filters in one compact row (revision 2026-12-02)

Operator, 2026-12-02: the filter area is too big at every width; chosen direction "one compact row". On tablets the filter box is about 450 px tall and pushes the card below the first screen; on laptops it is a full-height side panel beside the card.

#### 13.1 The row

- One bar under the One at a time / List switch, above Suggest, at full content width, in both views. It replaces the tablet box and the laptop side panel, so on laptops the results take the whole width (the letter stays at most 42 rem).
- In order: **Stage** chips (the three stages), **Area** (select, "Any area"), **Meeting** (select, "Any"), **Show** (People, Circles), **More filters (n)**, and **Clear all** only when a filter is on. Short visible labels sit before each select; no placeholder-only labels.
- **More filters (n)** opens the existing `Sheet` (bottom sheet on phones, centred dialog wider) with Interests, Challenges and *Faith-centred circles only*, with the same help texts. The footer button reads "Show N results", as the phone sheet does today. *n* counts what is on inside the sheet.
- 1280: one line, about 60 px. 768: may wrap to two lines, about 110 px. Nothing scrolls sideways.
- Phones keep one row too: **Filters (n)** beside nothing else, as today, but its sheet opens on Stage, Area, Meeting and Show, with the rest under a **More** disclosure in the same sheet, so the common filters are on its first screen.

#### 13.2 Behaviour, states and accessibility

- Changing any filter behaves as today (§5, §12.2): results update, One at a time goes back to the first card, Suggest and its states are unchanged, and nothing is requested beyond today's `GET /discover`.
- The bar is a `section` labelled "Filters" (heading visually hidden). Tab order follows the visual order. Closing the sheet returns focus to *More filters*. Chips keep `aria-pressed`. All controls ≥ 44 px.
- Empty results keep "No one matches all these filters yet" with *Clear all filters*.

#### 13.3 Acceptance criteria

| ID | Criterion | Story |
|----|-----------|-------|
| UX-064 | At 768 and 1280 the filter bar is at most 120 px and 72 px tall; the first card's name is on the first screen at 768 × 1024 | US-005 |
| UX-065 | Every filter of today is reachable, in the bar or in *More filters*; counts on *More filters (n)* and *Filters (n)* are right | US-005, UX-003 |
| UX-066 | Keyboard only: every control in order; the sheet opens, traps focus, closes with Escape and returns focus | UX-010 |
| UX-067 | axe at 375, 768 and 1280: no serious issue; no horizontal scroll at 320 with a wide font | UX-061 |
| UX-068 | Filters work while Suggest is loading, failed, unavailable or rate-limited, in both views | UX-003 |

### 14. Landing page (FR-042, AC-044, revision 2026-12-07)

Operator, 2026-12-07: a landing page for the demo, dark and cinematic, for future members. Of five prototype directions (branch `prototype/landing`, commit 29c2d21) the operator chose **A, "Flying profiles"**: "it gives the sense that my folks are already here, where they are typically harder to find." This section turns A into a contract; the prototype code is a reference and is not merged.

#### 14.1 User, task and route

- **Who**: a signed-out visitor, usually a founder in Hong Kong at one of the three stages (seasoned, new, thinking of starting). Fractional workers and people in career transition are future audiences (PRD OQ-21), so no copy names them.
- **Task**: understand in one screen that people like them are already here, then step inside.
- **Route**: `/`. Today `/` redirects to `/discover`. After this change `/` shows the landing page; when the session the root layout already loads says the person is signed in, the page replaces itself with `/discover`. While the session is unknown or fails, the landing page shows (signed-out is the common case at a demo, and a failed session check must not block the way in).
- **Ways in**: **Step inside** (the one accent button, in the hero and again at the end) and a quiet **Sign in** link top right. Both go to `/login`. The landing page has no app shell, tab bar or rail.

#### 14.2 Sections, in order

1. **Hero, full first screen.** Behind: the **profile wall**, five columns of small profile cards (avatar, first name, stage, a short "who" line) drifting slowly up and down at slightly different speeds, tilted about −8°, the outer columns softly blurred, under a dark radial veil so the centre stays readable. In front, centred:
   - eyebrow: "Seasoned · New · Thinking of starting"
   - `h1`: "Your people are *already here.*" (second line in the ember accent, italic Fraunces)
   - lede: "Founders in Hong Kong at every stage. Meet them one at a time, sit with a few in a circle, and show up to events worth your evening."
   - **Step inside →**
   - a small **Pause motion** toggle in the hero's bottom-right corner (§14.4).
2. **One at a time, try it.** Two columns from tablets up (copy left, card stack right); one column on phones (copy, then stack).
   - Heading: "Like the apps you know. Without the games." Body: "One person at a time, with the reason they might matter to you. Ask to connect, or pass quietly. You connect only when both of you say yes."
   - A stack of profile cards from the wall's people: avatar large, name, stage chip, the one-line summary, and one "Why" line in ochre that names a shared interest. Two buttons using the app's own verbs: **Not now** and **Ask to connect**. The top card flies left (Not now) or right (Ask to connect) and the next one comes forward.
   - A live message under the buttons says what the app would do, and that nothing happened here:
     - Ask to connect: "In the app, {name} would see your request and you'd connect only if {name} says yes. This preview sends nothing."
     - Not now: "In the app, nothing is stored and {name} is never told. This preview sends nothing."
   - After the last card it starts again from the first.
3. **Three ways to meet.** Three tall tiles with covers (`Cover` art from §9, dimmed), each with a chip, a title and one line:
   - *One at a time*: "Meet one person at a time, with a reason." (cover: none needed; use the wall's avatars as a small cluster on the dark field)
   - *Circles* (cover `circle-table`): "Founders' Table. Same faces, meeting again and again."
   - *Events* (cover `event-coffee`): "Founders' Coffee Morning. Every event is approved before it's listed."
   - The **1:1 walk-and-talk is not shown** (PRD P2, OQ-22). Showing it as "Coming soon" was considered and left out: a demo page that promises a feature invites the question "show me".
4. **On your terms.** Three short promises, each true of the built app: "Nothing is public by default. You choose whether you're in the directory, and what people see." · "Both people say yes. A request becomes a connection only when it's accepted." · "AI suggests, you decide. Every suggestion says why, and you can ignore it."
5. **End.** **Step inside →** again, and the line: "A demo on synthetic people. For founders in Hong Kong."

The demo label bar from the root layout stays on top (NFR-009, UX-012).

#### 14.3 Content rules

- **People**: only seeded people who are listed in the directory (Olivia, Felix, Grace, Mei, Ravi, Sam, Ken, Lily, Dee in today's seed), with their gallery avatar, stage label and a "who" line drawn from their public summary. Never an unlisted person, never faith, area or challenges. Cards may repeat to fill the columns. People without a face avatar show their avatar as in the app.
- **Static**: names, lines and covers are fixed copy in the page, not fetched, so a signed-out visitor triggers no data request (AC-044). The only call is the session check the root layout already makes (OQ-UX14).
- **No numbers that aren't true**: no member counts, no "12 going", no testimonials.
- Copy follows §3 tone: a host, not a network.

#### 14.4 Visual direction and motion

- **Dark page only.** Landing tokens, added beside the app tokens and used only on this page: `night` #070b09 (page), `night-2` #0e1612 (card fields), `ember` #ff7a2f → `ember-2` #ffb347 (the one accent: the Step inside gradient and the hero's second line), `ochre` #e9c46a (eyebrows and the Why line), `cream` #f4eddc (text), `dim` #9fb0a5 (secondary text). Fraunces for display, the app's sans for the rest.
- **Contrast** (WCAG 2.x, computed): cream on night 17.0:1; dim on night 8.7:1; dim on card #1a2a20 6.6:1; ochre on night 11.8:1; ember-2 on night 11.1:1; button text #1b0d03 on ember 7.3:1 and on ember-2 10.7:1. Focus ring: 2 px cream with a 2 px night offset, on every control.
- **Motion**: the wall loops over 34 to 62 s per column; the card flight takes about 0.5 s. Because the wall moves for more than 5 s beside other content, **Pause motion** stops it (WCAG 2.2.2); its state is kept for the visit. With `prefers-reduced-motion: reduce` the wall is still from the start, cards swap without flying, and the toggle reads "Motion off".
- Profile cards on the wall are decorative (`aria-hidden`); the people are introduced properly in section 2.

#### 14.5 Responsive behaviour

- **Phone (375)**: wall of three columns; the h1 on two or three lines; Step inside on the first screen without scrolling; section 2 in one column with the stack about 420 px tall and full-width buttons; tiles in one column.
- **Tablet (768)**: four wall columns; section 2 in two columns; tiles in three columns, shorter.
- **Laptop (1280)**: five wall columns; content width at most 1180 px.
- Nothing scrolls sideways at 320 with a wide font; the tilted wall is clipped by the hero.

#### 14.6 States

| State | What shows |
|---|---|
| Session loading | The landing page (no spinner) |
| Signed in | Replaced by `/discover` |
| Session check failed | The landing page; Step inside still goes to `/login`, where any real error shows |
| An avatar or cover fails to load | The card keeps its colour field and name; no broken-image icon |
| Reduced motion, or paused | Still wall; cards swap in place |
| Preview, after the last card | Starts again from the first card |

#### 14.7 Acceptance criteria

| ID | Criterion | Source |
|----|-----------|--------|
| UX-069 | Signed out at `/`: the landing page with an `h1`, Step inside and Sign in both going to `/login`, and the demo label; signed in at `/`: Discover | FR-042, AC-044 |
| UX-070 | Loading `/` signed out makes no request other than the session check, the page itself and its static files | AC-044 |
| UX-071 | Every person on the page is a listed seeded person with only name, stage, avatar and a public summary line; no fractional or in-transition copy, no walk-and-talk, no counts | AC-044, PRD §2 |
| UX-072 | The preview: Ask to connect and Not now move to the next card, announce the matching message in a live region, and send nothing | FR-042 |
| UX-073 | Pause motion stops the wall and keeps it stopped; with reduced motion nothing drifts or flies | AC-044, WCAG 2.2.2 |
| UX-074 | axe at 375, 768 and 1280: no serious issue; one `h1`; keyboard reaches Sign in, Step inside, Pause motion, the preview buttons and the final Step inside in that order, with a visible focus ring | UX-010 |
| UX-075 | Step inside is on the first screen at 375 × 812; no horizontal scroll at 320 with a wide font | §14.5 |

#### 14.8 Prototype

The hardest screen is already prototyped: variant A on `prototype/landing` (`frontend/app/landing-prototype/`, run `npm --prefix frontend run prototype:landing`, open `http://localhost:3300/landing-prototype?variant=A`). Differences from the prototype that this section decides: the copy no longer names fractional or in-transition people; the wall and stack use only listed seeded people; the tile set is One at a time, Circles and Events (no walk); the preview uses Ask to connect / Not now and says it sends nothing; Pause motion is added.

## Assumptions and approval

**Approval status**: `approved` (operator, 2026-11-15) ; the admin create-circle addition is approved separately (below). The late-attendance additions (UX-013, UX-014) were made at the operator's request the same day and are covered by this approval.

**Admin create-circle addition (2026-11-21)**: `approved` (operator, 2026-11-21). This adds scope (a new route, entry point and picker), so it is not covered by the 2026-11-15 approval. It covers §2 "Admin: create a circle" and its Recovery-path bullet, the §4 note, the §5 rows dated 2026-11-21 for `/circles` and `/circles/new`, the §6 "Create circle" bullets and UX-017 to UX-023. Cleared for `@frontend.eng` to build.

**Visual uplift, §9 (2026-11-29)**: `approved` (operator, 2026-11-29), with the title as a heading below the cover and covers that carry no meaning. Cleared for `@frontend.eng` to build.

**Relationship journal, §10 (2026-11-29)**: `approved` (operator, 2026-11-29). Cleared for `@frontend.eng` to build.

**Discover "One at a time", §12 (2026-11-30)**: `approved` (operator, 2026-11-30), with avatars on seeded people set by the migration, so no reseed is needed. Cleared for `@backend.eng` and `@frontend.eng` to build.

**Compact filters, §13 (2026-12-02)**: `approved` (operator, 2026-12-02), with *Show* kept in the bar. Cleared for `@frontend.eng` to build.

**Landing page, §14 (2026-12-07)**: `approved` (operator, 2026-12-07), walk left off the page. Cleared for `@frontend.eng` to build.

**Catch-up log, §11 (2026-11-29)**: `approved` (operator, 2026-11-29, with "No" dropped). Cleared for `@backend.eng` and `@frontend.eng` to build.

- **Unresolved decisions**: none blocking (OQ-UX03 remains open; OQ-UX04 kept at its default, 2026-11-21).
- **Catch-up revision (2026-11-21)**: records operator decisions and approved built pieces only: facilitators are members (2026-11-21), the five inventory additions (2026-11-19), and the phone rate-limit banner (2026-11-17). No new scope; these were already approved by the operator, so the `approved` status stands.
- **Operator choices already recorded (2026-11-15)**: design-system mode `create`; the two-bases-plus-one-accent concept; warm, community-like tone; Discover as the prototype screen; the ideation file used as optional input.
- **Assumptions**:
  - Route names follow the SAD's provisional list; `@frontend.eng` may rename them without changing the flows.
  - System fonts are used to avoid an external font request; a brand font can be added later.
  - Icons come from one open-source line icon set chosen by `@frontend.eng` (no icon font from a CDN).
  - (2026-11-21) The one-line descriptions of Toast, Sheet, Toggle, Card and Field are taken from `frontend.md` and `ux-review.md` H-009; the built components are the reference for their exact behaviour.
  - (2026-11-21) ux.md does not enumerate the tag vocabulary, so the OQ-B02 additions (`backend.md`) need no change here.
  - (2026-11-21, create circle) Field limits, defaults and errors are read from `backend/openapi.json` (`CircleCreate`: name 1–80, purpose 1–400, tags ≤ 6 from Interest/Challenge, labels 1–40, `admission_policy` default `approval`, `member_list_visibility` default `members`; responses 201/401/403/404/422) and `backend/app/services/circles.py` `create()` (404 "We couldn't find that person."; 422 "A faith label needs the faith tag turned on." / "A community label needs its tag turned on."). Admin-only is enforced by `AdminActor` on the route.
  - (2026-11-21) `GET /admin/users` returns every user with `display_name`, `stage` and `roles` and has no search parameter, so the picker filters client-side. This is fine at demo scale (synthetic seed); a large directory would need server search.
  - (2026-11-21) There is no notification channel, so the appointed facilitator learns of the circle from their Circles list; the consequence note tells the admin this rather than implying a message is sent.
  - (2026-11-21) The admin lands with Applicants and Settings visible because `can_manage_circle` includes the admin (`backend/app/services/policy.py`); the facilitator sees the same tabs via `i_am_facilitator`.
  - (2026-11-21) Leaving the page by browser Back or closing the tab is not guarded; only in-app Cancel and the back link ask before discarding.
  - (2026-11-21) No prototype was made for this flow: the operator scoped the output to `ux.md` only, and it reuses built components. Nothing here is visually verified.

## Sources

- `project-context/1.define/prd.md` (v1.1), `sad.md` (v1), `user-stories/US-001` to `US-024`, `system-description.md`
- `.claude/skills/product-design/` (SKILL, reference, states, accessibility)
- Operator answers, 2026-11-15: create; colour concept and example trios; tone (a); Discover prototype
- Operator ideation file `/Users/xiongzhilim/Downloads/community-ux-experiments.html` (external to the repo; read, not copied)
- 2026-11-21 revision: `project-context/2.build/backend.md` §5 (facilitators are members; OQ-B01, OQ-B02), `project-context/2.build/frontend.md` §8 and Open Questions (facilitator UI; Toast, Sheet, Toggle, Card, Field), `project-context/2.build/ux-review.md` H-007, H-009, H-010, F-023 to F-026
- Operator decisions: 2026-11-17 (phone rate-limit banner), 2026-11-19 (inventory additions), 2026-11-21 (facilitators are members; OQ-UX04 kept at default; Luma-style Events redesign parked)
- Create-circle addition (2026-11-21): operator-approved scope request (gap: no UI to create a circle or appoint a facilitator); `backend/openapi.json` (`CircleCreate`, `AdminUser`, `POST /circles`, `GET /admin/users`, enums `AdmissionPolicy`, `MemberListVisibility`, `MeetingMode`, `Area`); `backend/app/services/circles.py` (`create`, `_check_faith`, `_check_community`, `detail`); `backend/app/api/routes/circles.py`; `backend/app/services/policy.py` (`can_manage_circle`, `member_ids`); `frontend/app/(app)/circles/circles.tsx`, `circles/[id]/circle.tsx` (Settings tab copy and fields); `frontend/app/(app)/admin/admin.tsx` (Roles list pattern); `frontend/components/ui.tsx` (`PageHeader`, `TagPicker`, `Sheet`, `ConfirmDialog`, `Field`); `frontend/components/app-shell.tsx` (role-tools group); PRD FR-010, FR-011, MD-022 and the OQ-04 assumption

- Visual uplift (2026-11-29): operator picks and screenshots on branch `prototype/visual-uplift` (`frontend/app/(app)/events/_prototype/DECISION.md`, `project-context/design-references/prototype-events/` and `prototype-modules/`); `project-context/design-references/luma-events.md`; `frontend/components/`, `frontend/app/tokens.css`, `frontend/tests*/`; contrast computed locally (WCAG 2.x formula)

## Open Questions

- ~~**OQ-UX01** Palette.~~ Resolved 2026-11-15: **Palette A** (Ink / Azure / Vermillion). B and C are dropped from the build.
- ~~**OQ-UX02** Private-field label.~~ Resolved 2026-11-15: the short label **"Private: matching"**, with help text naming the admin and own-circle facilitators (UX-002).
- **OQ-UX03** The illustrator's Instagram was not viewed. If you want closer fidelity to specific posts, add screenshots or hex values to the workspace.
- ~~**OQ-UX04** Should Discover open on suggestions automatically on the first visit?~~ Resolved 2026-11-21: kept at the default, **no**; suggestions run only when the user presses Suggest, keeping model calls on-demand (MC-001).
- **OQ-UX05** (unparked 2026-11-29; addressed by §9, which resolves OQ-DR01 as generated covers, OQ-DR02 as timeline only, and OQ-DR03 as no category tints) A Luma-style Events redesign is recorded in `project-context/design-references/luma-events.md`. The operator parked it for a later iteration; it is not part of this spec.
- ~~**OQ-UX06** (spec drift, 2026-11-21) §6 still says reasons are "capped at 25 words by the backend". Operator decision OQ-B01 (`backend.md`) keeps about 25 words as the prompt target but drops only reasons over 35 words.~~ Resolved 2026-11-22 (operator): §6 now reads "about 25 words and are at most 35"; the backend drops reasons over 35 and never truncates.
- **OQ-UX07** (2026-11-21) Handing over facilitation is not built (PRD OQ-04), so a facilitator has no exit from their circle. A future flow would need its own UX pass.
- **OQ-UX08** (parked future work, 2026-11-21) Facilitators creating their own circles. Not specified; the create flow is admin-only, matching the PRD OQ-04 default and the `POST /circles` admin guard. Note that PRD §2 still reads "Creation rights are open (OQ-04)" while the PRD assumption limits creation to the admin; this spec follows the assumption.
- **OQ-UX09** (parked future work, 2026-11-21; ties to OQ-UX07) Changing or adding a facilitator on an existing circle. Not specified; `CircleUpdate` has no facilitator field, so a circle keeps the facilitator chosen at creation.

- **OQ-UX10** (2026-11-29) A real event category field, which the prototype guessed from titles, needs a PRD, SAD and API change. Deferred to the Define pass.
- **OQ-UX11** (2026-11-29) Whether cancelled events should stay in the Events list. The prototype changed the mock to list them, but the API lists approved events only. Not changed here.

- **OQ-UX12** (2026-11-29) The list needs per-connection note and open-item counts, which the SAD's indicative endpoints don't name. Proposed: counts on `GET /connections` rows for the actor, read without decrypting. For `@system.arch` or `@backend.eng` to confirm.
- **OQ-UX14** (2026-12-07, spec drift for `@product-mgr`) AC-044 says the landing page "calls no API", but the root layout loads the session on every page, and the signed-in redirect needs it. §14 reads AC-044 as "no data request beyond the session check". Reported, not patched.
- **OQ-UX13** (2026-11-29, SAD OQ-A14; closed by §11) The check-in form on the person page still prefills the other person's dates. §10 leaves that form unchanged; `@product-mgr` decides.

## Audit

- 2026-11-15 — persona: `ux-designer` — action: `*design-ux` — output: `project-context/1.define/ux.md`, `project-context/1.define/prototypes/discover.html` — `ui.design_system_mode`: `create` (default; no `ui` section in config) — `project.mode`: greenfield — contrast ratios computed locally (WCAG 2.x formula).
- 2026-11-15 — persona: `ux-designer` — action: `*draw-diagram` — files: `project-context/diagrams/ux-designer/core-journey.html`, `core-journey.svg` — type: journey (sentiment is a design hypothesis) — `diagram-design` commit `0b9b10cab3dbf695642fa1a6c4b4f60df9083689` — self_check OK.
- 2026-11-15 — persona: `ux-designer` — action: record operator approval — status `approved`; Palette A; short "Private: matching" label.
- 2026-11-15 — persona: `ux-designer` — action: `*design-ux` (update) — added the I was there flow, the host-tools Attendance lists, state rows and UX-013/UX-014 (US-025).
- 2026-11-21 — persona: `ux-designer` — action: `*design-ux` (revision, operator-requested catch-up) — output: `project-context/1.define/ux.md` only — folded in: facilitators are members (§2 Circles, Exits, Recovery paths; §5 two rows; §7 UX-015, UX-016), inventory additions Toast/Sheet/Toggle/Card/Field (§4), phone rate-limit banner exception (§6), OQ-UX04 resolved at default; added OQ-UX05 (Luma Events redesign parked), OQ-UX06 (reason-cap drift), OQ-UX07 (facilitator hand-over). Tag vocabulary not enumerated in ux.md, so skipped. No prototype, diagram or other file changed; no visual verification claimed. `ui.design_system_mode`: `create` — `project.mode`: greenfield.
- 2026-11-21 — persona: `ux-designer` — action: `*design-ux` (scope addition, operator-approved request: admin create-circle flow) — output: `project-context/1.define/ux.md` only — added §2 "Admin: create a circle" (entry, route, form, facilitator picker, submit, success, cancel) and a Recovery-path bullet, §4 no-new-component note, §5 ten rows, §6 create-circle bullets, §7 UX-017 to UX-023, OQ-UX08 and OQ-UX09 (parked); OQ-UX06 left unchanged; approval for this addition set to `pending` re-approval. Read-only inputs: `backend/openapi.json`, backend circles service/route/policy, frontend circles, admin and ui components. No backend, frontend, prototype or diagram change; no commit; no visual verification claimed. `ui.design_system_mode`: `create` (no `ui` section in `aamad.config.yml`) — `project.mode`: greenfield — runtime: `crewai` (config `runtime.target`; `AAMAD_TARGET_RUNTIME` not consulted, no runtime work).
- 2026-11-21 — operator approved the admin create-circle addition (UX-017 to UX-023) in the main session; status lines updated, no content change.
- 2026-11-22 — persona: `ux-designer` — action: `*design-ux` (operator-requested sync) — output: `project-context/1.define/ux.md` only — §6 reason length aligned to OQ-B01 (about 25 words, at most 35; dropped, never truncated) and OQ-UX06 struck as resolved; recorded the H-011 state (operator decision 2026-11-21, `project-context/2.build/ux-review.md`): §2 Circles bullet, §5 row, UX-022 success text. Circle cards intentionally unchanged. No prototype, diagram or other file changed; no commit; no visual verification claimed. `ui.design_system_mode`: `create` — `project.mode`: greenfield.
- 2026-11-29 — persona: `ux-designer` — action: `*design-ux` (visual uplift revision, operator-requested) — output: `project-context/1.define/ux.md` only — added §9 (tokens, Cover, Events A and D, Circles posters and page, UX-024 to UX-032), OQ-UX10 and OQ-UX11; OQ-UX05 unparked; approval `pending`. The prototype was viewed as screenshots; nothing on this branch is visually verified yet. `ui.design_system_mode`: `create` — `project.mode`: greenfield — runtime: `crewai`. Run in the main session as the persona; model: claude-opus-5-5.
- 2026-11-29 — operator approved §9 in the main session (title below the cover; covers carry no meaning); status line updated, no other change.
- 2026-11-29 — persona: `ux-designer` — action: `*design-ux` (PRD v1.3 slice 1) — output: `project-context/1.define/ux.md` §10 and `project-context/1.define/prototypes/journal.html` — three operator questions asked before writing; UX-033 to UX-046, OQ-UX12 and OQ-UX13 added; approval `pending` — sources: PRD v1.3, SAD (2026-11-29 update), US-026 to US-030, `connections.tsx` and `connection.tsx`, prototype branch commit 60515d8 (code and screenshots) — `ui.design_system_mode`: `create` — `project.mode`: greenfield — runtime: `crewai`. Run in the main session as the persona; model: claude-opus-5-5. No application source changed.
- 2026-11-29 — operator approved §10 in the main session; status line updated, no other change.
- 2026-11-29 — persona: `ux-designer` — action: slice reference only — v1.3 build order changed by the operator: 1 journal, 2 Discover "One at a time", 3 images, category and roles, 4 AI meet-up prep (was 2), 5 resources (was 4); Discover was 5. No requirement, acceptance criterion or ID changed. Entries above keep the old numbers. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`.
- 2026-11-29 — persona: `ux-designer` — action: `*design-ux` (operator change: catch-up log) — §11, UX-047 to UX-052; no prototype (reuses built components), nothing rendered. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`. Approval `pending`; no code changed.
- 2026-11-29 — operator approved the catch-up log in chat with one change: "No" is dropped, so an entry always means "we met" — §11 — persona: `ux-designer`.
- 2026-11-30 — persona: `ux-designer` — action: `*design-ux` (PRD v1.3 slice 2) — §12, UX-053 to UX-062; approval `pending` — sources: US-040, MD-039, MN-024, AC-042, `discover.tsx`, `filters.tsx`, prototype branch code and two screenshots (phone, laptop). No new prototype; nothing of §12 is rendered. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`. No application source changed.
- 2026-11-30 — persona: `ux-designer` — action: `*design-ux` (operator choices) — §12 revised: letter (A), See everyone, One at a time first, §12.8 avatars proposed, UX-063; prototype drawn with options A and B, rendered at phone and laptop size (avatar images are read from the untracked originals, initials otherwise). Approval still `pending`. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`.
- 2026-11-30 — persona: `ux-designer` — §12.8: licence confirmed by the operator; §12 still `pending`.
- 2026-11-30 — operator approved §12 in the main session; avatars set by the migration as well as the seed.
- 2026-12-02 — persona: `ux-designer` — action: `*design-ux` (operator request: filter area too big at every width; direction "one compact row" chosen by the operator) — §13, UX-064 to UX-068; approval `pending`. Sources: `discover.tsx`, `filters.tsx`, the `discover-one-*` baselines at 375, 768 and 1280. No prototype; nothing of §13 is rendered. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`.
- 2026-12-02 — operator approved §13 in the main session, with *Show* in the bar (§13.1 updated to match).
- 2026-12-07 — persona: `ux-designer` — action: `*design-ux` (PRD FR-042, AC-044; operator pick: prototype direction A "Flying profiles") — §14, UX-069 to UX-075, OQ-UX14; approval `pending`. Sources: `prototype/landing` commit 29c2d21 (code and screenshots at 1440 × 900 and 390 × 844), `lib/api/mock/seed.ts` (listed people), `components/card-actions.tsx` (Ask to connect), `components/signed-in.tsx` and `lib/app-context.tsx` (session check); contrast computed locally (WCAG 2.x formula). Walk-and-talk left off the page (OQ-22 proposal). Nothing of §14 is built or rendered beyond the prototype. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`.
- 2026-12-07 — operator approved §14 in the main session; status line updated, no other change.
