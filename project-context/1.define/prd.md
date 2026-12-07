# Product Requirements Document (PRD) — Entrepreneur Peers, Circles & Events

## Context & Instructions
PRD v1 produced by `@product-mgr` `*create-prd`. It replaces the owner draft `PRD-v0.md` as the authoritative product contract for the capstone MVP; PRD-v0 stays as a source. Requirement IDs (MD-*, MN-*, MC-*, MP-*, FR-*, NFR-*, AC-*) refer to `system-description.md`, which holds the full testable constraints. This PRD does not select an application pattern or a set of runtime agents; that is the SAD Pattern Decision (`@system.arch`).
**Status:** PRD v1.3, approved by the operator 2026-11-29 (2026-11-29: the next increment, a better demo on synthetic data; see §10. Earlier: v1.2, 2026-11-14: onboarding and the AI profile assistant; 2026-11-15: late attendance by claim or event code, and past-dated events; 2026-11-22: spec sync of the operator decisions of 2026-11-21 on facilitators, circle creation and admin self-approval). An MVP contract for a capstone that uses synthetic data only. It does not approve a real-user launch.

## Input Requirements

**Deep Research Report / MRD**: `project-context/1.define/mrd.md` (discovery-stage; no external research; quantitative market fields unknown)
**System Description** (optional): `project-context/1.define/system-description.md`
**System Concept**: A responsive web app that helps entrepreneurs turn an in-person event into lasting peer connections and ongoing support circles. It has an opt-in directory, a discovery tool with AI-suggested matches, private connections with mutual consent, circles, and events that an admin approves before they go live. It starts with a faith-centred entrepreneur community in Hong Kong and is open to all entrepreneurs, with faith optional.
**Selected Runtime**: crewai

## PRD Structure — Generate All Sections Below

### 1. Executive Summary

**Problem Statement** (Research-backed when MRD exists):

* Entrepreneurs who meet at in-person gatherings often leave without a way to reconnect. Following up after an event is "not typical", although repeat events build familiarity (organiser report, MRD-v0 §2). People who want ongoing support have no clear way into a lasting peer group (MRD hypothesis H1, H3).
* Quantified impact: **not available**. The evidence is qualitative organiser reports; no funnel or survey data exists (mrd.md Dimension 1).
* Scope: Hong Kong entrepreneurs. The beachhead is an existing faith-centred (Christian) entrepreneur community, and the product expands to all entrepreneurs at three stages: seasoned, new, and thinking about starting.

**Solution Overview** (Evidence-based):

* Private reconnection scoped to an event, with nothing visible by default; AI-suggested peers and circles with stated reasons; a path from a one-off event into ongoing circles; events published only after an admin approves them.
* Differentiators (hypotheses, untested): mutual consent at every step instead of exposing attendee lists; the link from events to circles; a faith-friendly setting where faith is optional, never a gate.
* Expected outcome for the capstone: an end-to-end demonstration on synthetic data in which the privacy boundaries are proven by tests and the AI suggestions are proven by evals. No demand outcome is claimed.
* **v1.3 increment**: make the demo better on synthetic data, in five slices: (1) relationship journal, (2) Discover "One at a time", (3) images, event category and roles, (4) AI meet-up prep, (5) resources with Editor's pick and a concept map. Prep is also a learning vehicle for choosing between a single call, a workflow and an agent. This is not the real-user pilot.

**Strategic Rationale**:

* Reconnection with consent tackles the reported gap without asking people to leave WhatsApp or LinkedIn for their conversations.
* Business case: **N/A for the capstone**. Its value is learning and a reversible prototype (MRD-v0 §8); monetisation is unknown (OQ-M05).
* Positioning: start where the operator has trust and access (the HK faith-centred community), then widen. A competitor audit is not done (OQ-M01).

### 2. Market Context & User Analysis

**Target Market / Users** (From Research or System Description):

* **Participant — seasoned entrepreneur**: looking for peers to give and receive support; may facilitate circles.
* **Participant — new entrepreneur**: looking for peers at a similar stage and for ongoing encouragement.
* **Participant — thinking of starting**: exploring; wants low-pressure access to people further along.
  All participants can set an optional, self-described faith context and choose whether matching may use it.
* **Organiser**: a user the admin has granted the role. Drafts events, assigns co-hosts and confirms attendance.
* **Admin**: approves or rejects every event; curates the venue directory; receives reports; grants roles; creates circles and names each circle's facilitator (operator decision 2026-11-21, synced 2026-11-22).
* **Circle facilitator**: manages a circle's details, admissions and member-list visibility. A facilitator is a member of every circle they facilitate: they are counted and listed as a member, never appear as an applicant, and cannot leave that circle (operator decision 2026-11-21, synced 2026-11-22). Being a facilitator grants no access beyond what MD-022 already gives. In this iteration only the admin creates circles; facilitators creating their own circles is parked (OQ-04). (v1.3) The admin can change or add a facilitator on an existing circle (MD-035).
* **Career changer** (v1.3): a label on resources only, not a kind of user and not a fourth stage (operator, 2026-11-29).
* **Future audiences** (2026-12-07, operator): fractional workers and people in career transition. Listed for later, not served now: no stage, filter, matching rule or copy targets them yet. They need their own Define pass (OQ-21).
* Segment size and growth: **unknown** (mrd.md). Geography: Hong Kong first; expansion is not yet defined (OQ-M03).

**User Needs Analysis**:

* Pain points (hypotheses): missed contact exchange; wanting familiar, ongoing support; wanting connections that fit shared challenges and practical preferences.
* Journey: admin approves event → register → attend (organiser confirms) → opt in → see event peers and AI suggestions → request → mutual accept → mutual contact share → optional follow-up report → discover and join a circle. (v1.3) Between meetings: write private notes → prepare for the next meet-up → meet again.
* Adoption barriers: privacy concern, low perceived need, reluctance to adopt another app, unwanted approaches. Enablers: an existing trusted community and repeat events.

**Competitive Landscape** (optional when MRD skipped):

* Alternatives in use today: WhatsApp private messages, LinkedIn or contact exchange, organiser records and manual counts, recurring coffee meetups.
* Inspiration only, not audited: Luma, Meetup, Timeleft, Lectures After Dark.
* Pricing benchmarks: N/A for the capstone.

### 3. Technical Requirements & Architecture

**Discovery constraints** (from system description when present):

* **Must do** (all tagged requirement except MD-017, which is an assumption): profile with stage (MD-001); opt-in directory (MD-002); event-scoped reconnection (MD-003); filter discovery (MD-004); AI suggestions where the user decides (MD-005); private requests (MD-006); mutual, revocable contact sharing (MD-007); block and report (MD-008); circles with an admission policy (MD-009); optional faith-tagged circles (MD-010); admin event gate (MD-011); registration, confirmation and attendance kept separate (MD-012); co-hosts (MD-013); curated venue directory (MD-014); follow-up self-report (MD-015); funnel metrics in separate units (MD-016); synthetic seed data (MD-017, assumption).
  **v1.3 must do** (requirement): journal (MD-026); remove connection (MD-027); template prep card (MD-028); "who you enjoy meeting" (MD-029); journal export (MD-030); AI prep (MD-031); uploaded covers (MD-032); avatar gallery (MD-033); event category (MD-034); facilitator changes (MD-035); resources (MD-036); Editor's pick (MD-037); concept map (MD-038); Discover "One at a time" (MD-039). MD-015 is amended: the check-in still holds no conversation content.
* **Must not** (all requirement): no automatic directory entry (MN-001); no automatic contact disclosure (MN-002); the AI has no write actions (MN-003); no faith inference, and faith used only with the user's opt-in (MN-004); no unapproved event visible (MN-005); association grants no access to private pair data (MN-006); registration is not attendance and not membership (MN-007); no real users or outreach (MN-008); no booking or payments (MN-009); no invented venues (MN-010); server-side authorization (MN-011); no sensitive disclosures required (MN-012); the profile assistant never saves by itself (MN-013), never infers faith or sensitive attributes or invents facts (MN-014); raw free text stays private and never reaches the suggestion model (MN-015); onboarding never gates consent features (MN-016).
  **v1.3 must not** (requirement): no reader but the author, and no feed into matching or metrics (MN-018); the prep source boundary (MN-019); no revealing or implying what else someone attended or joined, and no statement of absence (MN-020); own notes quoted as own notes (MN-021); safe images (MN-022); no model and no people in resources or the map (MN-023); "Not now" leaves no trace (MN-024); avatars carry no meaning (MN-025). MN-008 and MN-015 are amended; **MN-004 is unchanged**.
* **Must cost** (assumptions except MC-005): AI runs on demand only (MC-001); bounded model use, with one kickoff per request, `max_iter` ≤ 12 and ≤ 50 candidates (MC-002); p95 ≤ 15 s proposed (MC-003); spend and rpm cap set before evals (MC-004); degraded mode keeps discovery usable (MC-005, requirement); one profile-assistant call per "summarise" action, proposed ≤ US$0.01, within the US$20 total (MC-006). Spend cap confirmed 2026-11-14: US$20 total, ≤ US$0.05 per suggestion request.
  **v1.3 must cost** (requirement): prep bounds (MC-007); the US$20 split (MC-008), which supersedes the US$17 breaker once the operator applies it.
* **Must prove** (requirement except MP-006): access boundaries pass tests (MP-001); admin gate works and leaves a record (MP-002); AI eval passes (MP-003); end-to-end journey (MP-004); funnel metrics correct (MP-005); no demand claim (MP-006, assumption); profile assistant faithful and safe (MP-007).
  **v1.3 must prove** (requirement): journal privacy (MP-008); prep safe and preferred to the template (MP-009); pattern choice backed by evidence (MP-010); images and roles (MP-011); resources and Discover (MP-012).
* Feasibility notes for the architect: most behaviour is deterministic, access-controlled CRUD. The model-backed capabilities are suggestions (FR-005), the profile assistant (FR-023) and, in v1.3, AI meet-up prep (FR-033). The evaluation and controls should centre on data visibility and authorization. Whether suggestions need more than one agent is the architect's decision. (v1.3) The pattern for FR-033 is also the architect's decision (`*select-pattern`), under MP-010: at least two patterns on one contract and one set of cases, and the simplest that passes ships. This PRD fixes the sources, outputs, consent, cost and bars, not the pattern.

**Runtime constraints** (aligned with Selected Runtime):

* The AI component reads only a pre-filtered set of eligible candidates (opted in, not self, not blocked, capped). It has no tools that write to the database or call outside services (MN-003). Faith fields are excluded from model input unless the user has opted them into matching (MN-004).
* Data minimisation: model input carries only the profile fields matching needs; contact fields are never in model input. Prompt traces are logged under `project-context/2.build/logs`, using synthetic data only. (v1.3) Prep is stricter: no note text or prep text in app logs (NFR-006).
* CrewAI adapter controls to apply after the pattern is chosen: agents and tasks in YAML under `config/`; sequential process; `allow_delegation=false`; `max_iter` ≤ 12; `max_retry_limit` ≥ 2; crew-level `max_rpm`; `max_execution_time` matched to MC-003; memory=False; low temperature; a `Task.guardrail` that checks that every suggestion is eligible and its reason is grounded before results are returned.

**Integration Requirements**:

* External APIs and services: **none in the MVP** apart from the LLM provider used by the runtime. No calendar, messaging, payment, booking, Luma or Meetup integration.
* Storage: a persistent store with relational integrity across users, profiles, consents, requests, contact shares, blocks, reports, circles, memberships, events, hosts, registrations, attendance, venues, approvals, follow-ups and suggestion logs; (v1.3) journal notes and open items, prep consents, cover images and their review state, categories, facilitator nominations, resources, concepts and relations. Image storage, and protection of notes at rest, are the SAD's decisions. The draft PRD suggested a relational model; the final choice is the SAD's.
* Authentication: a synthetic login (pick a seeded persona) that sets a server-side session. The actor always comes from the session, never from client input (MN-011, NFR-001). Production authentication is deferred.
* Performance: suggestions p95 ≤ 15 s (confirmed 2026-11-14); non-AI pages respond interactively on the synthetic dataset. Scalability is not a capstone driver.

**Infrastructure Specifications**:

* Hosting: the smallest target that fits the MVP (a single service or a compose stack), chosen in the SAD and deploy.md.
* Compute: modest; dominated by LLM calls, which are capped (MC-002, MC-004).
* Network and security: secrets only in environment variables (`.env.example` names); no public exposure of real data, since there is none.
* Monitoring: funnel metrics (MD-016); AI prompt traces, latency, cost per request and guardrail outcomes (NFR-006).

### 4. Functional Requirements

**Core Features** (Priority P0):

* **Profile and stage** (FR-001, FR-021): *As a participant, I can create a minimal profile with my entrepreneur stage and optional details, so that others can find me if I choose.* Acceptance: the stage is required and limited to three values; no sensitive fields exist (MN-012); faith is optional and has its own matching opt-in.
* **Opt-in directory** (FR-002): *As a participant, I can choose to be listed in the directory.* Acceptance: AC-001.
* **Event reconnection** (FR-003): *As an attendee of an ended event, I can opt in to see other opted-in attendees of that event.* Acceptance: AC-002.
* **Discovery filters** (FR-004): *As a participant, I can filter people and circles by stage, interests and challenges, area and meeting preference.* Acceptance: results honour opt-in and blocks (AC-001, AC-005).
* **AI match suggestions** (FR-005): *As a participant, I can ask for suggested peers and circles and see why each was suggested, then decide what to do.* Acceptance: AC-007, AC-008, AC-009, and the eval gate AC-015.
* **Connection requests** (FR-006): *As a participant, I can send, withdraw, accept or decline private requests.* Acceptance: AC-003; duplicate and reverse requests are deduplicated and never auto-accepted.
* **Contact sharing** (FR-007): *As a connected pair, we each choose whether to share contacts, and either of us can revoke.* Acceptance: AC-004.
* **Block and report** (FR-008): *As a participant, I can block someone or report them to the admin.* Acceptance: AC-005; a report is visible in the admin view.
* **Circles** (FR-009): *As a participant, I can find circles, join them or request to join according to policy, and leave at any time.* Exception (2026-11-21, synced 2026-11-22): a facilitator cannot leave a circle they facilitate, because handing over facilitation is parked (OQ-04). Acceptance: AC-011, AC-010.
* **Event submission and admin approval** (FR-012, FR-013, FR-014): *As an organiser, I submit a draft event; as the admin, I approve or reject it; only approved events are visible.* Acceptance: AC-006.
* **Registration and attendance** (FR-015): *As a participant, I can register and withdraw; as an organiser, I confirm who attended.* Acceptance: AC-002, MN-007.
* **Late attendance** (FR-025, FR-026, Should): *As someone who joined the app after an event, I can say "I was there" and either enter the event code the host shared (confirmed at once, within 7 days) or wait for the host to approve, so that I can still reconnect with people I met.* Acceptance: AC-021, AC-022; the reconnection list stays behind confirmed attendance (MN-017).
* **Past-dated events** (FR-027, Should): *As an organiser, I can add an event that already happened, so that its attendees can reconnect.* It still goes through admin approval. Acceptance: AC-023.
* **Synthetic seed data and persona login** (FR-021): the seed covers every stage, an approved and a pending event, a faith-tagged and a general circle, and blocked and declined cases. Acceptance: AC-014 runs on it.
* **Onboarding** (FR-022): *As a new participant, I get a short guided start (name and stage → what I'm looking for → interests and challenges → discovery choice) and can skip anything optional.* Acceptance: AC-016.
* **AI profile assistant** (FR-023): *As a participant, I can describe myself in my own words and get a structured draft (tags and a one-line summary) that I edit, accept or discard.* Acceptance: AC-017, AC-018; eval MP-007.
* **Field visibility** (FR-024): *As a participant, I choose per field whether it is shown on my profile or used for matching only.* *Matching only* fields are seen by the suggestion model, the admin, and facilitators of a circle I belong to or have applied to; every staff view is logged, and this is explained when I make the choice. Acceptance: AC-019, AC-020. Permitted matching fields are listed in MD-021 (OQ-03 resolved); staff access is defined in MD-022 (OQ-11 resolved).
**Increment v1.3** (in build order; each slice is releasable on its own):

*Slice 1 — Journal (Must)*

* **Journal** (FR-028): *As a participant, I can keep private notes and open items about each person I'm connected with, so that I remember what matters to them.* Acceptance: AC-024, AC-025; no content notice beyond "Only you can see this" (operator), worded so it stays true for server-stored notes (MN-018).
* **Remove connection** (FR-029): *As a participant, I can end a connection privately.* Acceptance: AC-026, AC-027.
* **Template prep card** (FR-030): *As a participant, I can open a short card before a meet-up.* Acceptance: MD-028; works with AI off.
* **Who you enjoy meeting** (FR-031, Should): *As a participant, I can see patterns in my own ratings and notes.* Acceptance: MD-029, AC-025.
* **Export** (FR-032, Should): *As a participant, I can take my own journal with me.* Acceptance: AC-028; no contact details.

*Slice 2 — Discover (Should)*

* **One at a time** (FR-041): *As a participant, I can look at one person, circle or event at a time, and go back to the list at any point.* Acceptance: AC-042.

*Slice 3 — Images, category and roles (Should)*

* **Covers** (FR-034): *As an organiser, facilitator or admin, I can give an event or circle a real cover.* Acceptance: AC-035 to AC-037.
* **Avatars** (FR-035): *As a participant, I can choose an illustrated avatar from the gallery.* Acceptance: MD-033, MN-025.
* **Category** (FR-036): *As an organiser, I say what format my event has; as a participant, I can filter by it.* Acceptance: AC-038.
* **Facilitator changes** (FR-037): *As the admin, I can nominate another facilitator; as a facilitator, I can hand over and leave.* Acceptance: AC-039; the roles matrix in §10.2.

*Slice 4 — AI meet-up prep (Should)*

* **AI prep** (FR-033): *As a participant, I can ask for help preparing to meet one person I have turned prep on for.* Acceptance: AC-029 to AC-034. It ships only if every MP-009 bar passes; otherwise the template card stays.

*Slice 5 — Resources (Should)*

* **Resources and Editor's pick** (FR-038, FR-039): *As a participant, I can suggest and browse useful resources; as the admin, I approve them and choose Editor's picks.* Acceptance: AC-040.
* **Concept map** (FR-040): *As a participant, I can see how resources and ideas relate, as a map or a list.* Acceptance: AC-041.

*Landing page (Should, 2026-12-07)*

* **Landing page** (FR-042): *As a signed-out visitor, I see what Peers & Circles is and that people like me are already here, and I can step inside.* Acceptance: AC-044. Operator pick: prototype direction A, "Flying profiles" (branch `prototype/landing`), dark and cinematic. Signed-in people still go straight to Discover.

**Enhanced Features** (Priority P1, in MVP scope as Should):

* Circle facilitator management (FR-010); faith-context circle tag and filter (FR-011); co-host assignment (FR-016); optional link from an event to a circle (FR-017); curated venue directory with "Unknown" fields (FR-018, AC-012); catch-up log (FR-019, AC-013, AC-043; *(amended 2026-11-29: was a fixed first and second follow-up report)*); funnel metrics view labelled synthetic (FR-020).

**Future Features** (Priority P2):

* A real-user pilot, with production authentication, consent wording, retention and deletion, and a defined process for responding to reports (PRD-v0 S01, S09, S10).
* Venue booking requests, reservations, payments, refunds; user-submitted venues.
* Built-in chat; email, SMS or WhatsApp notifications; promotional communications.
* Luma, Meetup and social connectors (subject to verified APIs).
* Recurring events and circles; waitlists and capacity allocation.
* Business coaching and mentorship; richer formats (dinners, lectures, blind networking).
* Native mobile apps.
* (v1.3) Uploaded faces; account deletion; contacts in the journal export; prep for several people or for an event; AI image screening; a separate editor role; a career-changer stage; real or linked resources; facilitators creating circles; blocking admin self-approval; hiding Join from the admin; the "What do you need right now?" chooser; WhatsApp as a contact channel.
* (v1.3) Model-assisted concept extraction for the real version. The operator's candidate is an LLM-maintained wiki structure (after Karpathy); it is a pointer, not a requirement, and needs its own Define pass, controls and evals.
* (2026-12-07) **1:1 walk-and-talk**: inviting one connection to walk a suggested route together. Listed first, built later; until then the landing page may show it only marked "Coming soon" (OQ-22). Serving fractional workers and people in career transition (OQ-21).

### 5. Non-Functional Requirements

**Performance Requirements**:

* AI suggestions and (v1.3) AI prep: p95 ≤ 15 s with a visible loading state (MC-003, MC-007).
* Non-AI interactions: interactive on the synthetic dataset; no formal throughput target.
* Availability: demo-grade; no uptime target for the capstone.

**Security & Compliance**:

* Server-side authorization on every read and write, with the actor taken from the session (NFR-001, MN-011).
* Field-level response filtering: contact data and private pair data are never sent to clients without authorization (NFR-002).
* Faith is voluntary, self-described, never inferred or verified (MN-004). Locations are coarse only (MN-012).
* Admin decisions and reports are logged with actor and timestamp (NFR-008); (v1.3) so are cover decisions and removals, facilitator changes, resource decisions and export events (never content).
* (v1.3) Journal notes are server data about named people. Being private in the app is not the same as being unreadable by someone with database rights; the SAD states that control and the UI claims no more than is true (MN-018). Uploads follow MN-022 and NFR-010.
* Compliance: N/A for synthetic data. (v1.3) Notes about third parties and uploads join the list of personal-data gates before any real-user pilot: notice, retention, access and deletion requests, and account deletion. Personal-data obligations are a gate before a real-user pilot (system-description §2).

**Scalability & Reliability**:

* Scaling is deferred; the candidate cap and on-demand calls bound the AI load.
* If a suggestion fails, times out or exceeds the budget, the user gets a clear message and filter discovery keeps working (MC-005, AC-009).

### 6. User Experience Design

**Interface Requirements**:

* A responsive web app for phone and desktop widths, meeting WCAG 2.1 AA as a baseline (NFR-007).
* Main areas: Directory, Discover (filters plus "Suggest"), Connections (requests, contacts), Circles, Events, and an Admin area (event approval queue, reports, venues, roles). (v1.3) Adds the journal inside Connections, a Resources area, and cover, resource and facilitator work in Admin.
* Visual direction and components belong to `@ux.designer` (`ux.md`).
* (v1.3) `@ux.designer` revises `ux.md` before each slice's build. Operator picks already made are inputs: Connections variant 3, Discover variant 3, 2D map with a small 3D inset (none on phones). Branches `prototype/visual-uplift` and `prototype/concept-map` are references and are not merged.

**Human–system interaction**:

* Every consequential action (request, accept, share contact, join, publish) is an explicit human action. The AI only suggests; (v1.3) the AI prep card is a proposal that nothing stores or sends.
* Every flow has empty, loading and error states. Declines stay private according to policy (OQ-06).
* Explainability: each suggestion shows the shared fields it relied on. AI suggestions are clearly labelled, and synthetic data and self-reports are labelled (NFR-009).

### 7. Success Metrics & KPIs

**Business / Operational Metrics**:

* Capstone: the end-to-end journey (MP-004) passes and the funnel metrics (MD-016) compute correctly on seed data. No demand or growth targets are set (MRD-v0 §8, MP-006).
* Funnel units for a future pilot: opportunities offered, opt-ins, requests, acceptances, and pairs with a first and a second catch-up. *(operator-approved 2026-11-29)* A pair's number of catch-ups is the higher of the two people's own counts, over active and ended connections, so one meet-up logged by both counts once; it may undercount when each logs a different one. Each is reported with its counts and denominators; thresholds are open.

**Technical Metrics**:

* 100% of privacy and access tests pass (MP-001, MP-002).
* AI eval (MP-003): 100% of suggestions eligible; 100% of reasons grounded; 0 faith reasons without opt-in; relevance against the gold set ≥ 80% agreement with the hand-labelled synthetic gold set (OQ-02 resolved).
* Cost: per-request and total spend within the cap (MC-004); suggestion latency p95 within target (MC-003).
* (v1.3) Journal and prep: MP-008 100%; MP-009 safety bars at 0 or 100% and ≥ 60% blind preference on ≥ 20 pairs; prep ≤ US$0.05 and p95 ≤ 15 s. One rater and 20 pairs is a weak signal (12 of 20 has a 95% interval of roughly 39% to 78%), so report it as a release bar, never as proof of usefulness.

**User Experience Metrics**:

* Task completion in the scripted journey, with no dead ends; empty and error states present for every flow. Real satisfaction measurement is deferred to a pilot.

### 8. Implementation Strategy

**Development Phases**:

* Phase 1 (Define): system-description ✓, MRD ✓, PRD (this document) → user stories → SAD with its five decisions (`@system.arch`) → `ux.md` (`@ux.designer`).
* Phase 2 (Build): Setup → backend (domain, authorization, crew) → frontend → integration → QA → evals → security assessment.
* Phase 3 (Deliver): deploy configs, CI, runbook, user guide. No live deploy without operator authorization.
* v1.3: this PRD → `*create-stories` → `@system.arch` SAD update (journal storage and protection, images, prep `*select-pattern`, controls) → `@ux.designer` → build slice by slice. No fixed date. Each slice has its own QA, its security re-check, evals where a model is involved (slice 4), and its own promotion on the operator's word. Work can stop after any slice with a working demo.
* The visual uplift (PR #1) is merged to `main` but not promoted; it promotes separately, before slice 1.

**Resource Requirements**: one operator-learner with AAMAD personas. Spend cap: US$20 total, ≤ US$0.05 per suggestion request; (v1.3) split by MC-008. The capstone deadline was 28–29 Nov 2026 (OQ-08); v1.3 has no fixed date.

**Risk Mitigation** (v1.3): the template card ships first, so prep always has a working fallback; boundary tests (AC-030 to AC-032) are written before prep is built; spend is read from the console before any prep eval (MC-008).

**Risk Mitigation** (MVP): privacy boundaries are built and tested first; the AI is added on top of a working filter baseline; the eval gate comes before release. The manual demand experiment runs separately and is not done by agents (mrd.md recommendations).

### 9. Launch & Go-to-Market Strategy

* Capstone: a demo only, on synthetic data. No public launch.
* After the capstone, conditional on evidence: run the owner-led manual reconnection experiment at an HK gathering (MRD-v0 §5); if it shows voluntary opt-in and mutual value, consider a real-user pilot with the HK faith-centred community once the P2 safeguards are in place; then open to all entrepreneurs (trigger is OQ-M03).

### 10. Increment v1.3 — Decisions and Roles

#### 10.1 Operator decisions, 2026-11-29

| Topic | Decision |
|-------|----------|
| Goal and order | A better demo on synthetic data; journal → Discover → images, category, roles → AI prep → resources with Editor's pick and map (operator, 2026-11-29; reordered the same day). Slice by slice, no fixed date |
| Journal | On the server; author only (not the admin); deletable any time; never for matching. Includes the template card, "who you enjoy meeting", and export without contacts. No content notice |
| Ending | New *Remove connection*: the remover's notes are deleted and the other person's notes stay read-only until they delete them. This refines "deleted when the connection ends". Block only hides. Account deletion is not built, so "deleted when the account ends" waits for the pilot |
| AI prep | In scope, after the journal. Consent per connection; one person per request; result not stored; sources as in MN-019; own notes quoted as own notes |
| Faith in prep | B's faith field only when public **and** B's matching opt-in is on; MN-004 stands |
| Prep bars and comparison | MP-009, MP-010: two patterns required; an agent is optional and never deployed |
| Spend | US$20 total stays; live breaker US$8, prep evals US$5 |
| Images | Covers are uploads (attestation, type and size limits, metadata removed). A changed event cover waits while the old one stays live; circle covers are reportable and removable. Profile pictures are illustrated avatars from a supplied gallery (AI-generated; the operator changed this from photorealistic faces the same day) |
| Category | Format list, required; no faith category |
| Roles | Facilitator change, addition and handover only |
| Resources | Members suggest and the admin edits; synthetic entries; career changer is a label; not AI; concepts and relations by hand for the demo |
| Concept map | 2D by default, small 3D inset, list one tap away, none of the inset on phones |
| Catch-ups | A **+ Log a catch-up** button and an open-ended list of one's own entries replace the fixed first and second forms. Entries are the author's only, which closes the other person's dates and `met` being shown (SAD OQ-A14). In slice 1, before it merges |
| Discover | One at a time beside the list; neutral order; "Not now" is forgotten. FDC ideas stay parked |
| Landing page *(2026-12-07)* | Direction A "Flying profiles": the sense that your people, usually hard to find, are already here. Signed-out visitors only; future members are the audience. Fractional and in-transition audiences and the 1:1 walk are future work |

#### 10.2 Roles and permissions matrix

Rows marked **v1.3** are new; the rest describe the build as read on 2026-11-29. Roles add up: an organiser, facilitator or admin is also a participant.

| | Participant | Organiser | Co-host | Facilitator | Admin |
|---|---|---|---|---|---|
| How someone gets it | Synthetic sign-in | Admin grants in Roles | That event's organiser assigns | Admin names at creation; **v1.3** admin nominates, person accepts | Seeded |
| How it ends | Not in scope | Admin removes | Organiser removes | **v1.3** steps down or admin removes, if another remains | Not in scope |
| Event: draft | – | Create, edit, submit own | Edit that event | – | – |
| Event: approve or reject | – | – | – | – | Yes, logged; may approve own (accepted risk) |
| Event: cancel | – | Own | – | – | Any |
| Event: attendance, claims, code | – | Own | That event | – | – |
| Event: cover (**v1.3**) | – | Upload for own | – | – | Approve or reject |
| Circle: create | – | – | – | – (parked) | Yes |
| Circle: edit details, admit applicants | – | – | – | Own circles | Any |
| Circle: cover (**v1.3**) | Report | Report | Report | Upload for own circles | Upload, remove |
| Circle: change facilitator (**v1.3**) | – | – | – | Accept, step down | Nominate, remove |
| *Matching only* fields (MD-022, logged) | – | – | – | Own members and applicants | All |
| Another pair's requests, contacts, check-ins | – | – | – | – | – |
| Journal and prep (**v1.3**) | Own only | Own only | Own only | Own only | Own only |
| Resources (**v1.3**) | Suggest, browse | Suggest, browse | Suggest, browse | Suggest, browse | Also approve, pick, edit concepts |
| Reports, venues, metrics, roles | File a report | File a report | File a report | File a report | Review and manage |

Known and accepted in v1.3: the admin can approve their own event or resource (logged); circle cards still show Join to the admin; facilitators cannot create circles.

## Quality Assurance Checklist

- [x] Requirements traceable to MRD, system description, or recorded Assumptions
- [x] Technical specifications feasible with the selected runtime adapter
- [x] Success metrics aligned with stated objectives
- [x] MVP vs Future Work boundaries explicit (v1.3 slices in §4; deferrals in §4 P2)
- [x] Market sections marked N/A when MRD was intentionally skipped (MRD not skipped; unknown market data is marked unknown)

## Sources

- `project-context/1.define/system-description.md` (2026-11-10): all MD, MN, MC, MP, FR, NFR and AC IDs.
- `project-context/1.define/mrd.md` (2026-11-10): beachhead, hypotheses, risks, recommendations.
- `project-context/1.define/PRD-v0.md` (owner draft, 2026-11-08): roles, journeys, safeguards S01–S10, funnel contract, scenarios T01–T12, roadmap.
- `project-context/1.define/MRD-v0.md` (owner draft, 2026-11-08).
- Operator direction, 2026-11-10: brief, elicitation answers, and the beachhead decision.
- `.claude/rules/adapter-crewai.md`; `aamad.config.yml`.
- 2026-11-22 spec sync: operator decisions of 2026-11-21 as recorded in `project-context/2.build/backend.md` (§5, Open Questions: facilitators are members, admin self-approval, OQ-B02), `project-context/2.build/frontend.md` (§8, §9, Open Questions: admin create-circle, parked items), `project-context/2.build/qa.md` (QA-003) and `project-context/1.define/ux.md` (create-circle addition, OQ-04 inconsistency).
- v1.3: operator decisions and 24 interview answers, 2026-11-29 (project memory and chat; consolidated in §10.1). Code read on `main` at 3cd4ed8: `backend/app/services/policy.py`, `circles.py`, `connections.py`, `events.py`, `db/models.py`. Prototype decisions: `prototype/visual-uplift` (`connections/_prototype.tsx`, `events/_prototype/DECISION.md`) and `prototype/concept-map` (`resources/_prototype/DECISION.md`). Spend: `2.build/evals.md`, `3.deliver/deploy.md`.

## Assumptions

- The onboarding and profile-assistant answers given by the operator on 2026-11-14 are recorded in system-description.md (MD-018 to MD-021) and supersede the US-002 "form only" profile entry.

- PRD-v0 is superseded on these points: audience (all entrepreneurs, faith optional), the admin event gate (added), venue booking (deferred), AI suggestions (now in the MVP, where PRD-v0 put AI after a baseline), and data (synthetic only).
- The filter-discovery baseline in FR-004 satisfies PRD-v0's "non-AI baseline first" intent; FR-005 is built on top of it.
- Organiser-confirmed attendance makes someone eligible to reconnect for the synthetic MVP; it must be revisited before a pilot.
- ~~Circle creation is limited to the admin and facilitators the admin appoints, pending OQ-04.~~ Superseded 2026-11-22 by the operator decision of 2026-11-21: in this iteration only the admin creates circles, naming the facilitator when creating it. Facilitators creating their own circles, and changing or adding a facilitator, are parked for the next iteration (OQ-04).
- (2026-11-22) A facilitator is a member of every circle they facilitate (operator decision 2026-11-21; built as recorded in `2.build/backend.md` §5). This changes no MD, MN or AC ID; it clarifies FR-009 and FR-010.
- (2026-11-22) Admin self-approval is accepted as is for the MVP (operator decision 2026-11-21): the admin may grant themselves the organiser role and approve an event they drafted. MD-011 and AC-006 still hold, since every event passes the admin gate and the approval is logged (NFR-008). This is an accepted risk to revisit before a real-user pilot.
- (2026-11-22) The PRD does not enumerate the tag vocabulary, so the OQ-B02 additions of 2026-11-21 (`2.build/backend.md`) need no change here.
- The MC-002 and MC-003 values are proposed defaults.
- v1.3 defaults, accepted by the operator 2026-11-29: note and open-item limits (MD-026); prep rate limit 10 per hour; 5 MB cover limit; a facilitator who steps down becomes an ordinary member; a removed pair may connect again later through a new request, and removal keeps past funnel counts; the admin may publish a resource they submitted (logged), as with events.
- v1.3: the code today has no "end connection" or "delete account", a block keeps the connection, and an approved event cannot be edited at all, so MD-027 and the cover change in MD-032 are new behaviour.
- v1.3: the US$5 to 6 of past eval spend mentioned in the interview was an agent estimate, not a measurement; MC-008 relies on the provider console.
- v1.3: the prep boundary limits what prep tells A. It does not limit what A writes in their own notes, which A controls.

## Open Questions

- OQ-04 Circle creation rights, default admission policy, capacity, facilitator powers. Partly answered by the operator 2026-11-21 (synced 2026-11-22). **Resolved:** facilitators are members of the circles they facilitate (counted, never applicants, cannot leave); for this iteration only the admin creates circles and names the facilitator. **v1.3 (2026-11-29):** changing, adding and handing over facilitation are in scope (MD-035). **Parked:** facilitators creating their own circles. **Still open:** default admission policy (the build defaults to approval), capacity, and member removal.
- OQ-05 Whether events are public without login or invite-only.
- OQ-06 Request expiry and retry, and what the sender sees after a decline.
- OQ-07 Circle success criterion.
- ~~OQ-08 Capstone deadline and demo format.~~ Answered by the operator 2026-11-21: deadline the weekend of 28–29 Nov 2026 (earlier if possible); the demo is a live-deployed app.
- OQ-10 Admin actions available on a report.
- OQ-M01 External market and competitor research.
- OQ-M03 The trigger for moving from the beachhead to all entrepreneurs.
- ~~OQ-13 **Avatars**.~~ Resolved 2026-11-29 (operator): illustrated avatars, not photorealistic faces. The gallery is the 15 the operator generated in Higgsfield (11 people, 4 without a face), from `project-context/design-references/avatars/prompts.md`, on their own plan and outside the US$20. Avatars may repeat across people in the demo (operator, 2026-11-29); more can be added later. The operator confirmed on 2026-11-30 that the plan's terms allow use in a public web app. Seed personas may have avatars, repeated as needed and assigned arbitrarily (MN-025).
- ~~OQ-14 **Spend to date**.~~ Operator, 2026-11-29: "it's ok" — the MC-008 split stands. No figure was recorded, so the MC-008 console check and halt rule still apply before the first prep eval.
- OQ-15 **Protection of notes at rest** and what "Only you can see this" may say (SAD, `@security.eng`). Blocks slice 1's UI copy.
- ~~OQ-16 **Third-party interests in notes**.~~ Accepted by the operator 2026-11-29 **for synthetic data only**: B is not told that A keeps notes or sends them to a model, and B has no opt-out. It stays a gate before any real-user pilot, together with a review of "no content notice".
- ~~OQ-17 **Reconnecting after removal**.~~ Accepted 2026-11-29: B's kept notes stay under *Past connections*. With only two people, B can infer who removed the connection; accepted.
- OQ-18 **Prep output shape** (sections, length) and the blind-rating procedure, to be fixed by SAD and evals before the first run. Is one rater on 20 pairs enough (§7)?
- OQ-19 **Resources**: summary length, resource types, the starting concept list, and who writes the 30 to 40 entries. Default: drafted in Build, approved by the operator.
- OQ-20 **Image storage** location and cost, whether the demo-reset wipes uploads, and whether a cancelled event stays in the Events list (ux.md OQ-UX11).
- OQ-21 **Future audiences** (2026-12-07): what fractional workers and people in career transition need that founders don't (stage, filters, circles), and whether they change the beachhead (OQ-M03).
- OQ-22 **Walk-and-talk** (2026-12-07): routes, safety wording, and whether a walk is a catch-up, an event or its own thing. Until answered, the landing page shows it only as "Coming soon", or not at all (`@ux.designer` proposes).

## Audit

- 2026-11-10 — persona: `product-mgr` — action: `*create-prd` — output: `project-context/1.define/prd.md` — runtime resolved: `crewai` (env `AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml`) — mode: greenfield — no application pattern or agent roster prescribed — Prompt Trace omitted: this is a Define-phase artifact.
- 2026-11-14 — persona: `product-mgr` — action: `*create-prd` (v1.1 update) — added FR-022 to FR-024 (onboarding, AI profile assistant, field visibility); resolved OQ-01, OQ-02 and OQ-03; added OQ-11 — runtime resolved: `crewai`.
- 2026-11-14 — persona: `product-mgr` — action: `*create-prd` (v1.1 update) — OQ-11 resolved: staff access to *matching only* fields for the admin and own-circle facilitators, with logging and disclosure (MD-022, AC-020).
- 2026-11-15 — persona: `product-mgr` — action: `*create-prd` (v1.2 update) — added FR-025 to FR-027 (late attendance by claim or event code; past-dated events).
- 2026-11-22 — persona: `product-mgr` — action: `*create-prd` (v1.2 spec sync, operator-requested) — folded in the 2026-11-21 operator decisions: facilitators are members (§2, FR-009 exception); admin-only circle creation with facilitator-created circles and facilitator changes parked (§2, Assumptions; resolves the §2/Assumptions inconsistency reported in ux.md); admin self-approval accepted (Assumptions); OQ-04 split into resolved, parked and open; OQ-B02 needs no PRD change. No new requirement IDs. Closes the PRD half of QA-003 — runtime resolved: `crewai`.
- 2026-11-29 — persona: `product-mgr` — action: `*create-prd` (v1.3) — output: `prd.md`, with matching IDs in `system-description.md` (MD-026 to MD-039, MN-018 to MN-025, MC-007, MC-008, MP-008 to MP-012, FR-028 to FR-041, NFR-010, NFR-011, AC-024 to AC-042) — operator interviewed before writing (24 questions) — five slices, roles matrix, MD-015, MN-008, MN-015 and NFR-006 amended, MN-004 kept — OQ-13 to OQ-20 opened; OQ-04 narrowed — no application pattern prescribed — runtime resolved: `crewai` (env `AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml`) — mode: greenfield — run in the main session as the persona, because the interview needs the operator; model: claude-opus-5-5 — no code, SAD, ux or story changed — Prompt Trace omitted: Define-phase artifact.
- 2026-11-29 — persona: `product-mgr` — action: `*create-prd` (v1.3 operator follow-up) — OQ-13, OQ-14, OQ-16 and OQ-17 resolved; v1.3 defaults accepted; portrait prompts written to `project-context/design-references/portraits/prompts.md` at the operator's request; no requirement ID changed — runtime resolved: `crewai`.
- 2026-11-29 — persona: `product-mgr` — action: `*create-prd` (v1.3 operator change) — profile pictures changed from AI-generated faces to illustrated avatars (FR-035, MD-033, MN-008, MN-025, OQ-13); prompts replaced and moved to `project-context/design-references/avatars/prompts.md` (the `portraits/` path in the entry above no longer exists) — runtime resolved: `crewai`.
- 2026-11-29 — operator approved v1.3 in chat; stories US-026 to US-040 written (`*create-stories`).
- 2026-11-29 — persona: `product-mgr` — action: `*create-prd` (v1.3 operator change) — avatar gallery is 15, repeats allowed (OQ-13, US-034); no requirement ID changed — runtime resolved: `crewai`.
- 2026-11-29 — persona: `product-mgr` — action: `*create-prd` (v1.3 operator change) — v1.3 build order changed by the operator: 1 journal, 2 Discover "One at a time", 3 images, category and roles, 4 AI meet-up prep (was 2), 5 resources (was 4); Discover was 5. No requirement, acceptance criterion or ID changed. Entries above keep the old numbers. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`.
- 2026-11-29 — persona: `product-mgr` — action: `*create-prd` (operator change: catch-up log) — FR-019, §7 funnel rule and §10.1 amended. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`. Approval `pending`; no code changed.
- 2026-11-29 — operator approved the catch-up log in chat with one change: "No" is dropped, so an entry always means "we met" — FR-019, §7, §10.1 — persona: `product-mgr`.
- 2026-11-30 — persona: `product-mgr` — OQ-13: avatar licence confirmed by the operator in chat; no requirement ID changed.
- 2026-12-07 — persona: `product-mgr` — action: `*create-prd` (operator change: landing page) — FR-042, AC-044 added (§4, §10.1, `system-description.md`); fractional workers and people in career transition listed as future audiences (§2); 1:1 walk-and-talk listed as P2; OQ-21, OQ-22 opened. Source: operator in chat, after reviewing `prototype/landing`. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`. Approval `pending`; no code changed.
- 2026-12-07 — operator approved the landing page update in chat (FR-042, AC-044, future audiences, walk-and-talk as P2, OQ-21, OQ-22) — persona: `product-mgr`.
