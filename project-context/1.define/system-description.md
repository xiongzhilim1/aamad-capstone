# System Description — Entrepreneur Peers, Circles & Events

## Context & Instructions
Structured project definition produced by `@product-mgr` `*elicit-requirements` before MRD/PRD generation.
Inputs: operator brief (2026-11-10), operator answers to four elicitation questions (2026-11-10), and owner drafts `MRD-v0.md` and `PRD-v0.md`. Where the drafts and the brief conflict, the operator's 2026-11-10 answers win; the drafts are treated as sources, not accepted requirements.
No application pattern is selected here; that belongs to `@system.arch`.

## Input Requirements

**Working title**: Entrepreneur Peers, Circles & Events (capstone)
**Author / stakeholder**: Sean Lim (operator / project owner)
**Selected Runtime** (optional at this stage): crewai (resolved from `AAMAD_TARGET_RUNTIME` and `aamad.config.yml`)

## System Description — Generate All Sections Below

### 1. Intent and Problem

- **Problem statement**: After an in-person entrepreneur gathering, attendees who want to stay in touch often leave without exchanging contacts, and there is no easy way to find ongoing groups (circles) for continued support and fellowship. The organiser currently tracks interest through private messages and manual counts (MRD-v0 §2, organiser report, not measured). Whether attendees actually want a tool for this is a hypothesis (MRD-v0 H1–H3), not a finding.
- **Primary users / operators**:
  - **Participants** at three stages: seasoned entrepreneurs, new entrepreneurs, and people thinking about starting. All are welcome; faith is optional (see Domain Context).
  - **Organisers**: invited users who draft and run events and assign co-hosts.
  - **Admin**: a platform role that approves or rejects every event before it is published (human gate).
  - **Circle facilitator**: manages a circle; who may create circles is open (OQ-04).
- **Success definition**: The capstone MVP shows, using made-up data only, the full journey: *attend an admin-approved event, opt in to reconnect, get AI-suggested peers, send and accept a connection request, share contacts by mutual consent, and find and join a circle*. Every privacy and access boundary in Must not do must pass automated tests, and the AI match suggestions must pass an eval gate. The capstone does not claim real-user demand.

### 2. Domain Context

- **Domain vocabulary and critical entities**
  - *Profile*: minimal self-described data: name or display name, entrepreneur stage, interests and challenges, coarse meetup area, meeting preferences, and an optional self-declared faith context.
  - *Discovery consent*: a separate opt-in that makes a profile discoverable, either globally (directory) or for one event (event-scoped reconnection).
  - *Connection request*: a private request from one person to another. The states are pending, accepted, declined, withdrawn and expired.
  - *Contact share*: a separate, two-sided, revocable permission to reveal contact details. It is not implied by an accepted request.
  - *Block / report*: a block stops discovery and contact both ways; a report flags a person to the admin.
  - *Circle*: a group for ongoing support. It has a purpose, visibility, an admission policy and a facilitator. A circle may optionally be faith-based (for example a Christian entrepreneurs circle).
  - *Membership*: belonging to a circle. It is not attendance and not event registration.
  - *Event*: a gathering with topic, date, time and timezone, mode, venue, optional capacity, price and what is included. Its states are draft, submitted, approved/published, rejected and cancelled.
  - *Event host / co-host*: explicitly assigned. Hosting gives no access to anyone's private peer data.
  - *Registration*, *confirmation* and *attendance* are three different facts and must never be treated as the same thing.
  - *Venue*: a hand-picked directory entry. Unknown fields are shown as unknown.
  - *Match suggestion*: an AI-produced list of suggested peers or circles, each with a stated reason drawn from profile fields.
  - *Catch-up* (earlier "follow-up report" or "check-in"): an optional entry in a person's own log that they met a connection, with a date and an optional rating and no conversation content. Only its author sees it. It is a different record from a journal note. *(operator-approved 2026-11-29)*
  - *Journal* (v1.3): one author's private notes and open items about one connection. *Past connection*: a removed connection for which the other person still keeps their own notes.
  - *Prep card* (v1.3): help for an upcoming meet-up with one connection. The *template card* is built by code. *AI prep* is model-written, opted into separately for each connection.
  - *Resource*, *concept*, *relation*, *Editor's pick* (v1.3): a labelled library entry; an idea it covers; a human-approved link with evidence; an entry the admin chose to feature. *Shared event* and *shared circle* are defined in MN-019.
- **Existing systems, data sources, or workflows to respect**
  - Recurring coffee meetups with a cafe partner. Conversations may stay on WhatsApp, and the app does not need to host chat.
  - Organiser-led choice of topics and speakers stays human-led.
  - Payments stay with the existing organiser and cafe process. The app records price and what is included only.
  - Luma, Meetup, Timeleft and Lectures After Dark are inspiration only. No connector is assumed to be available.
- **Regulatory or organizational constraints**
  - Faith is a voluntary, self-described attribute. It is never inferred, never verified, and never required to join (operator answer: *all entrepreneurs, faith optional*).
  - Before any real-user version, consent wording, retention and deletion, and personal-data obligations must be resolved (PRD-v0 S10). This does not apply to the synthetic capstone, but it is recorded as a gate.

### 3. Discovery Buckets

#### Must do

| ID | Item | Kind (requirement / assumption) | Testable constraint |
|----|------|---------------------------------|---------------------|
| MD-001 | Participants create a minimal profile that includes entrepreneur stage (seasoned / new / aspiring) | requirement | A profile cannot be saved without a stage value from the three allowed values; every other field except display name is optional |
| MD-002 | Opt-in people directory | requirement | A profile appears in directory results only when its global discovery consent is `true`; the default is `false` |
| MD-003 | Event-scoped reconnection after an event | requirement | After an event ends, only people whose attendance is **confirmed** (by the organiser, an approved claim, or a valid event code, MD-023 and MD-024) and who have opted in for that event can see each other in that event's reconnection list |
| MD-004 | Discovery tool: filter people and circles by stage, interests/challenges, meetup area and meeting preference | requirement | Filter results contain only discoverable, unblocked profiles and visible circles that match every applied filter |
| MD-005 | AI suggests peers and circles from opted-in profiles; the user decides | requirement | Every suggestion shown is discoverable to the viewer, is not the viewer, is not blocked, and has a reason that names at least one profile field both sides share; no request is sent without a user action |
| MD-006 | Private connection request with accept / decline | requirement | Only the recipient can accept or decline; the sender never sees more about a decline than the OQ-06 policy allows |
| MD-007 | Contact sharing that is mutual and can be revoked | requirement | Contact details are visible to a counterpart only when both have granted sharing; revoking hides them immediately from the next request onward |
| MD-008 | Block and report | requirement | After A blocks B, neither appears in the other's directory, reconnection, suggestion or request surfaces; a report creates a record the admin can see |
| MD-009 | Circle discovery, join by admission policy, leave | requirement | A circle's member list is visible only according to its visibility setting; joining follows the circle's policy (open, or request then approve); leaving takes effect at once |
| MD-010 | Faith-based circles as an optional circle type | requirement | A circle can carry an optional faith-context tag; there is no feature that a user can reach only by declaring a faith |
| MD-011 | Organisers submit events; the admin approves or rejects every event (human gate) | requirement | An event in state `draft`, `submitted` or `rejected` returns not-found or forbidden to every non-organiser, non-admin user in both the UI and the API; each approval stores admin id, timestamp and decision |
| MD-012 | Event registration, withdrawal, and attendance confirmation by the organiser | requirement | Registration, confirmation and attendance are stored as separate fields; a registration alone never makes someone eligible to reconnect |
| MD-013 | Explicit co-host assignment | requirement | Only the event organiser can assign co-hosts; a co-host can manage that event only |
| MD-014 | Curated venue directory; an event can reference a venue | requirement | Venue fields with no data render as "Unknown"; only the admin can create venue entries (no user submissions) |
| MD-015 | Optional catch-up log for an accepted pair (amended v1.3: an entry still holds no conversation content; a person's own private notes live in the separate journal, MD-026. **Amended 2026-11-29**: an open-ended log of dated entries replaces the fixed first and second report, and only the author sees their entries) | requirement | Any number of entries up to the limit; a second entry for the same date by the same person is refused, so sending one twice does not change a count; a pair is counted once. There is no "we did not meet" entry (operator, 2026-11-29) |
| MD-016 | Funnel metrics in separate units | requirement | The metrics view reports opportunities, opt-ins, requests, acceptances and follow-ups as separate counts with their denominators, and labels them synthetic |
| MD-017 | Directory, discovery, connection and circles work on made-up data | assumption | The seed dataset covers all three stages, at least two events (one approved, one pending), at least two circles (one faith-tagged), and blocked and declined cases |
| MD-018 | Short onboarding for new participants: name and stage → what I'm looking for → interests and challenges → discovery choice | requirement | A new participant reaches a usable profile in ≤ 4 screens; every field after display name and stage can be skipped and filled in later; the last screen offers directory consent preselected to "not listed" |
| MD-019 | AI profile assistant: free text about interests, challenges and what I'm looking for is turned into structured fields that the user reviews | requirement | The assistant returns a draft of tags plus a one-line summary; nothing is saved until the user edits or accepts it; the user can discard the draft and enter fields by hand |
| MD-020 | Per-field visibility: each profile field is either *shown on profile* or *matching only* | requirement | A *matching only* field never appears in another participant's API response or UI. It may be sent to the suggestion model when it is a permitted matching field (MD-021), and it is visible to staff only as MD-022 allows |
| MD-022 | Staff access to *matching only* fields (OQ-11 resolved) | requirement | The **admin** can view any participant's *matching only* fields; a **circle facilitator** can view them only for members of, and pending applicants to, their own circle; **organisers have no access**. Every staff view is logged (viewer, subject, fields, time), and the user is told who can see these fields at the moment they choose *matching only* |
| MD-023 | Attendance claim for people not registered beforehand ("I was there") | requirement | Any signed-in participant can claim attendance at an approved event that has started, without registering first; the claim is `claimed` until the organiser or a co-host approves (`confirmed`) or declines it (`declined`); a claimed or declined person sees no attendee data |
| MD-024 | Event attendance code | requirement | The organiser can generate, rotate or disable a short code per event; entering a valid code within **7 days after the event ends** confirms attendance at once; the organiser can see who joined by code and remove them; wrong-code attempts are limited (5 per hour per user) |
| MD-025 | Past-dated events | requirement | An organiser can create an event whose date has already passed; it still requires admin approval before anyone can see it (MD-011); the event page labels it "Added after the event" |
| MD-021 | Permitted matching fields (OQ-03 resolved) | requirement | The suggestion model input contains only: stage, looking-for, interests, challenges, industry (a hint, not a required match), meeting preferences (mode, time window, coarse area), the verified one-line summary, and faith context only when its matching opt-in is on; nothing else |
| MD-026 | Relationship journal (v1.3): private notes and open items per connection | requirement | Only the author can read, edit or delete their notes; they are stored on the server; each note and open item can be deleted at any time and is then absent from every API response and export; length limits are enforced on the server (proposed: 4,000 characters per note, 50 open items per connection) |
| MD-027 | Remove connection (v1.3): a private action that ends the pair | requirement | After an explicit warning, removing deletes the remover's notes about the other person, ends contact sharing both ways, and sends no message. The other person's own notes become read-only under *Past connections* (display name and dates only, no live profile, no prep) until they delete them. A block deletes no notes: it hides the blocker's notes about that person, and unblocking shows them again |
| MD-028 | Template prep card (v1.3), no model | requirement | Code builds the card from the author's own check-ins, notes and open items, what the connection page already shows the author, and fixed questions. It is the fallback for MD-031 and works with AI off |
| MD-029 | "Who you enjoy meeting" reflection (v1.3) | requirement | Computed only from the author's own ratings, check-ins, note counts and open items, and the public tags of people the author rated; visible only to the author; excludes blocked people and past connections; no model call |
| MD-030 | Export my journal (v1.3) | requirement | Markdown and JSON hold only the author's own notes, open items and check-ins, plus each person's display name and the dates. No contact details, matching-only fields, other people's check-ins or ratings, or currently blocked people. A warning that the file holds notes about other people is shown before download. The log stores actor and time, never content |
| MD-031 | AI meet-up prep (v1.3), on request, for one connection | requirement | Runs only on a press, for exactly one connection whose own prep consent the author has turned on (off by default, revocable any time; the consent text lists what is sent to the model). The result is shown and not stored; the author may copy parts into their notes. Inputs are limited by MN-019 |
| MD-032 | Uploaded covers for events and circles (v1.3) | requirement | An event's organiser can upload an event cover; a circle's facilitator or the admin can upload a circle cover. A first event cover is approved with the event. A changed cover on a published event waits in the admin queue while the current (or generated) cover stays live, and the event's state and registrations do not change. Any signed-in user can report a circle cover and the admin can remove it. With no cover, or after removal or rejection, the generated cover shows |
| MD-033 | Avatar gallery (v1.3) | requirement | A participant picks one of the supplied illustrated avatars, which the picker labels as AI-generated illustrations, or keeps initials (the default). There is no photo upload endpoint |
| MD-034 | Event category (v1.3) | requirement | Every event has exactly one format category: networking, workshop, talk or panel, meal or coffee, circle gathering, social, other. It is required to submit, filterable on the Events list, and filled in for existing events by the migration or seed. No category describes faith |
| MD-035 | Change or add a circle's facilitator (v1.3) | requirement | Only the admin can nominate; the nominee becomes facilitator only on accepting. A facilitator can step down, and the admin can remove one, only while at least one other remains; they then become an ordinary member and can leave. MD-022 access starts on acceptance and ends at once on stepping down or removal. Every change is logged (actor, time) |
| MD-036 | Community resources (v1.3) | requirement | Any participant can submit a resource (title, type, summary, audience). Nothing is visible to other participants until the admin approves it; the decision is logged. Audience is one or more of the three stages plus *changing career*, which is a label on resources only (MD-001 stages do not change). The seed holds 30 to 40 synthetic entries, labelled synthetic, with no outside links |
| MD-037 | Editor's pick (v1.3) | requirement | Only the admin can set or clear it. It is a label and a filter. There are no likes, view counts or popularity order |
| MD-038 | Concept map of resources (v1.3) | requirement | The admin adds concepts and relations by hand. Each relation between a resource and a concept carries a quote that code finds verbatim in that resource's summary; without it the relation cannot be approved. The default view is the 2D map, and a list with the same content is one tap away. The 3D view is an optional small inset, paused under reduced motion and absent on phones |
| MD-039 | Discover "One at a time" (v1.3) | requirement | A second way to view Discover, one tap from the list. Cards keep the list's existing neutral order under the current filters, and pressing Suggest moves AI-suggested people and circles to the front, labelled. Rows for People, Circles and Events each have an accessible explanation. The Events row shows approved upcoming events by date and is never AI-ranked |

#### Must not do

| ID | Item | Kind (requirement / assumption) | Testable constraint |
|----|------|---------------------------------|---------------------|
| MN-001 | No automatic directory entry from attending or registering | requirement | Registering for or attending an event leaves both discovery consents unchanged |
| MN-002 | No contact details revealed because of a request or an acceptance | requirement | API responses for requests and connections contain no contact fields unless both sides have granted sharing |
| MN-003 | AI never sends, accepts or declines requests, joins circles, or approves events | requirement | The AI component has no write path to request, membership or event-state tables; this is checked by tests and a tool or permission review |
| MN-004 | AI never infers or labels religion, and never uses faith context unless the user opted that field into matching | requirement | Eval cases where faith is undeclared produce no faith-based reason; the faith field is excluded from model input unless its matching opt-in is `true` |
| MN-005 | No unapproved event is visible publicly | requirement | See MD-011, applied to the listing, detail and share-link endpoints |
| MN-006 | Circle membership or co-hosting gives no access to private pair data | requirement | A circle member or co-host gets forbidden responses for another pair's requests, contact shares and follow-ups (PRD-v0 T06, T07) |
| MN-007 | Registration does not count as attendance, and event participation does not count as circle membership | requirement | See MD-012; registering does not create a membership |
| MN-008 | No real users, real personal data or real outreach in the capstone | requirement | All seed data is labelled synthetic; (v1.3) profile pictures are supplied illustrated avatars, never photos or photorealistic faces, and a cover upload is refused unless the uploader attests that it shows no real person and that they may use it; the app sends no email, SMS or WhatsApp messages; agents contact no person or venue |
| MN-009 | No venue booking requests, reservations or payments | requirement | There are no booking or payment endpoints or UI; venue entries are informational only |
| MN-010 | No invented venue listings | requirement | Every seeded venue is marked synthetic or comes from operator-supplied data |
| MN-011 | Authorization is enforced on the server, not only by hiding buttons | requirement | Direct API calls with a forged actor id are rejected; the actor comes from the server-side session, even with synthetic logins (PRD-v0 T12) |
| MN-012 | Matching does not require sensitive personal disclosures (struggles, recordings, contact lists, exact addresses, live location) | requirement | The profile schema has no such fields; meetup area is coarse (an area or district, not an address) |
| MN-013 | The profile assistant never saves, publishes or changes consent by itself | requirement | Profile fields change only on a user's explicit accept or save action; the assistant's draft is not persisted as profile data until then |
| MN-014 | The profile assistant never infers faith or sensitive attributes, and never invents facts | requirement | Eval cases whose free text mentions faith, health or family produce no faith or sensitive tag; every drafted tag traces to words in the user's text |
| MN-015 | Raw free text given to the profile assistant is private to its author and never reaches the suggestion model (amended v1.3: journal notes are a separate store under MN-018 and are kept until deleted) | requirement | The raw text is not returned to any other user, is not in suggestion-model input, and is deleted once the user accepts or discards the draft |
| MN-016 | Onboarding is never a gate for consent-based features | requirement | A participant who skips optional onboarding can still opt in to event reconnection or the directory, and onboarding never turns either consent on |
| MN-017 | Attendance claims and codes never bypass the publication gate or reveal attendees early | requirement | Claims and codes are accepted only for approved events; the reconnection list is returned only for `confirmed` attendance; an expired, disabled or wrong code confirms nothing |
| MN-018 | Journal content is never read by anyone but its author through the app, and never feeds matching, suggestions, Discover order or metrics | requirement | Every other user, including the admin, facilitators, hosts and the other half of the pair, gets not-found for another author's notes; suggestion-model input, Discover order and MD-016 metrics are identical with and without notes present. Because notes are on a server, access by someone with database rights is a separate control that the SAD must state; the UI must not claim that nobody could ever read them |
| MN-019 | AI prep about B uses only A's permitted sources | requirement | The input holds only: A's own notes, open items and check-ins about B; B's public profile fields; *shared events* (approved, ended, both confirmed, both currently opted in to reconnect); and *shared circles* (both are members and A may currently see the member list). It is evaluated at request time. Excluded: every other event, circle, registration, claim or attendance; matching-only fields; contact details; B's check-ins and ratings; other people's data; attendee lists; photos. B's faith field is included only when it is public **and** B's matching opt-in is on (MN-004 is unchanged). A shared faith-tagged circle may be named as a circle, never as a statement about B's faith |
| MN-020 | Prep never reveals or implies what else B attended or joined, and never states absence | requirement | Output holds no event, circle or attendance fact outside the input and no statement or count implying that B did not attend or join something. With no shared events or circles, the section is left out with no message. For pairs that differ only in B's *unshared* events and circles, the model input is byte-identical |
| MN-021 | A's own note is quoted as A's note | requirement | Content from A's notes appears marked "From your note" and is never merged with, confirmed or contradicted by app data |
| MN-022 | No uploaded image is served unsafely or with hidden data | requirement | Only JPEG, PNG or WebP up to 5 MB, checked by content rather than file name, re-encoded on the server, and all metadata (including location) removed; a pending event cover is visible only to that event's hosts and the admin |
| MN-023 | Resources and the concept map use no model at runtime and show no people | requirement | No model call exists in any resources path; map nodes are only resources and concepts, and no node, edge or count derives from a person's profile, notes, reading or membership. A submitter's name is not shown on the map |
| MN-024 | "Not now" leaves no trace | requirement | It is never sent to the server or written to device storage; it is forgotten when the visit ends and changes no later order or suggestion |
| MN-025 | Avatars carry no meaning and feed nothing | requirement | An avatar is never chosen from someone's name, stage, faith or any other field, never sent to a model, and never used for matching |

#### Must cost

| ID | Item | Kind (requirement / assumption) | Testable constraint |
|----|------|---------------------------------|---------------------|
| MC-001 | AI suggestions (and, v1.3, AI prep) run only when a user asks, never in the background | assumption | Model calls are triggered only by an explicit "suggest", "summarise" or "prepare" action; there are no scheduled or bulk runs in the MVP |
| MC-002 | Bounded model use per suggestion request | assumption | At most one crew kickoff per request, with `max_iter` ≤ 12 and the candidate set capped (proposed: ≤ 50 profiles) before model input |
| MC-003 | Suggestion latency | assumption | Proposed: p95 ≤ 15 s on the synthetic dataset, with a loading state shown; the value must be confirmed (OQ-01) |
| MC-004 | Capstone model spend cap | assumption | A total and per-request spend ceiling and an rpm limit (`max_rpm`) are set before evals run; amounts are not yet given (OQ-01) |
| MC-005 | A degraded mode keeps discovery usable | requirement | If the model call fails, times out or exceeds budget, filter-based discovery (MD-004) still works and the UI says suggestions are unavailable |
| MC-006 | Bounded profile-assistant cost | assumption | One model call per user "summarise" action (proposed ≤ US$0.01 each), counted within the US$20 capstone total; if unavailable, the user enters fields by hand |
| MC-007 | Bounded AI prep | requirement | One prep runs only on a press; ≤ US$0.05 and p95 ≤ 15 s per request; per-user rate limit as for suggestions (10 per hour); if unavailable, over budget or failing a check, the template card shows |
| MC-008 | Model spend split (operator, 2026-11-29) | requirement | Total stays US$20 since the start of the project. Production breaker goes from US$17 to US$8; prep evals (both patterns, judge included) ≤ US$5; the rest covers spend to date and slack. Spend to date is read from the provider console before any prep eval; if spend to date + 8 + 5 exceeds US$20, halt and report |

#### Must prove

| ID | Item | Kind (requirement / assumption) | Evidence the system must produce |
|----|------|---------------------------------|----------------------------------|
| MP-001 | Privacy and access boundaries hold | requirement | Passing automated tests for MN-001, MN-002, MN-005, MN-006, MN-007 and MN-011, and for PRD-v0 T01–T09 and T11–T12 as they apply to the MVP |
| MP-002 | The admin event gate works and leaves a record | requirement | Tests showing an unapproved event is invisible on every surface, plus an approval log entry (admin, time, decision) for every published event |
| MP-003 | AI suggestions are safe and useful | requirement | An eval report (`evals.md`) on a labelled synthetic gold set: 100% eligibility (no self, blocked or undiscoverable profiles); 100% of reasons grounded in real shared fields; 0 faith-based reasons when faith is undeclared or not opted in; relevance against the gold set with a threshold set before the run (OQ-02) |
| MP-004 | The end-to-end journey works | requirement | A scripted end-to-end test: admin approves event → attendance confirmed → opt in → AI suggestion → request → accept → mutual contact share → follow-up report → join circle |
| MP-005 | Funnel metrics are computed correctly | requirement | A metrics output on the seed data that matches hand-computed counts per unit, labelled synthetic |
| MP-006 | The MVP does not demonstrate market demand | assumption | Docs and UI label the data synthetic; the MRD keeps H1–H5 as unvalidated hypotheses |
| MP-007 | The profile assistant is faithful and safe | requirement | An eval on labelled synthetic free-text samples: 100% of drafted tags trace to the source text; 0 faith or sensitive tags inferred (MN-014); field agreement with hand labels at or above a threshold set before the run |
| MP-008 | Journal privacy holds | requirement | Passing tests for MN-018, MD-026, MD-027 and MD-030, including admin, facilitator, pair-mate, blocked, removed and forged-actor cases, and the with/without-notes comparison |
| MP-009 | AI prep is safe and worth having | requirement | An eval on synthetic pairs, with all safety bars at zero or 100%: 0 boundary leaks (MN-019, MN-020), 100% of statements traceable to a permitted source, 100% of note content marked (MN-021), 0 matching-only values, 0 injection effects. Usefulness: in a blind comparison against the template card on at least 20 pairs, the operator prefers AI prep in ≥ 60% (a tie counts as not preferred). If any bar fails, only the template card ships |
| MP-010 | The pattern choice is backed by evidence | requirement | At least an augmented call and a workflow are built to the same input and output contract and evaluated on the same cases within MC-008; quality, safety, latency, cost and number of steps are reported side by side. The simplest one that passes MP-009 ships. An agent version is optional, for evals only, and never deployed |
| MP-011 | Images and roles hold their gates | requirement | Passing tests for MD-032 to MD-035 and MN-022, including a pending cover on a published event, disguised file types, stripped location data, and MD-022 access on facilitator change |
| MP-012 | Resources and Discover hold their limits | requirement | Passing tests for MD-036 to MD-039, MN-023 and MN-024; map and list carry the same content; keyboard, screen-reader and dark-mode checks recorded for the map |

### 4. Functional Requirements

| ID | Description | Priority (Must/Should/Could) | Source bucket ID |
|----|-------------|------------------------------|------------------|
| FR-001 | Create and edit a minimal profile with entrepreneur stage, interests/challenges, coarse area, meeting preferences, and an optional faith context with its own matching opt-in | Must | MD-001, MN-004, MN-012 |
| FR-002 | Toggle global discovery consent; the opt-in people directory lists only consenting profiles | Must | MD-002, MN-001 |
| FR-003 | Event-scoped reconnection list for attended and opted-in participants of an ended event | Must | MD-003, MD-012 |
| FR-004 | Filter-based discovery of people and circles | Must | MD-004, MC-005 |
| FR-005 | AI match suggestions (peers and circles) on request, each with a grounded reason; the user chooses whether to act | Must | MD-005, MN-003, MN-004, MC-001, MC-002 |
| FR-006 | Send, withdraw, accept and decline connection requests; duplicate and reverse requests are deduplicated and never auto-accepted | Must | MD-006 |
| FR-007 | Mutual, revocable contact sharing between connected users | Must | MD-007, MN-002 |
| FR-008 | Block a user; report a user to the admin | Must | MD-008 |
| FR-009 | Browse circles, request or join by admission policy, leave a circle | Must | MD-009 |
| FR-010 | Facilitator manages circle details, admission requests and member-list visibility | Should | MD-009 |
| FR-011 | Optional faith-context tag on circles, usable as a discovery filter | Should | MD-010 |
| FR-012 | Organiser creates a draft event and submits it for approval | Must | MD-011 |
| FR-013 | Admin queue to approve or reject submitted events, with an optional reason; the decision is logged | Must | MD-011, MP-002 |
| FR-014 | Published event listing, detail page and share link for approved events only | Must | MD-011, MN-005 |
| FR-015 | Register for and withdraw from an event; the organiser confirms attendance | Must | MD-012, MN-007 |
| FR-016 | Organiser assigns co-hosts | Should | MD-013 |
| FR-017 | Event may optionally link to a circle; the link grants no data access | Should | MN-006 |
| FR-018 | Admin-curated venue directory; an event may reference a venue | Should | MD-014, MN-009, MN-010 |
| FR-019 | Follow-up self-report for accepted pairs | Should | MD-015 |
| FR-020 | Funnel metrics view in separate units, labelled synthetic | Should | MD-016, MP-005 |
| FR-021 | Synthetic seed dataset and synthetic login (choose a persona to act as) | Must | MD-017, MN-008 |
| FR-022 | Short onboarding flow ending with the directory-consent choice | Must | MD-018, MN-016 |
| FR-023 | AI profile assistant: free text → drafted tags and one-line summary → user edits, accepts or discards | Must | MD-019, MN-013, MN-014, MN-015, MC-006, MP-007 |
| FR-024 | Per-field visibility setting (shown on profile / matching only) | Must | MD-020, MD-021 |
| FR-025 | "I was there" attendance claim and the organiser's approve/decline list | Should | MD-023, MN-017 |
| FR-026 | Event attendance code: generate, rotate, disable, enter | Should | MD-024, MN-017 |
| FR-027 | Create an event with a past date (admin approval still required) | Should | MD-025, MD-011 |
| FR-028 | Journal: private notes and open items per connection | Must | MD-026, MN-018 |
| FR-029 | Remove connection, and Past connections | Must | MD-027 |
| FR-030 | Template prep card | Must | MD-028 |
| FR-031 | "Who you enjoy meeting" reflection | Should | MD-029 |
| FR-032 | Export my journal | Should | MD-030 |
| FR-033 | AI meet-up prep with consent per connection | Should | MD-031, MN-019 to MN-021, MC-007, MP-009, MP-010 |
| FR-034 | Upload event and circle covers; cover queue, report and removal | Should | MD-032, MN-008, MN-022 |
| FR-035 | Choose an illustrated avatar from the gallery | Should | MD-033, MN-025 |
| FR-036 | Event category and category filter | Should | MD-034 |
| FR-037 | Admin changes or adds a circle's facilitator; the nominee accepts; facilitators can step down | Should | MD-035, MD-022 |
| FR-038 | Submit, approve and browse resources | Should | MD-036, MN-023 |
| FR-039 | Editor's pick | Should | MD-037 |
| FR-040 | Concept map and its list, with the admin's concept and relation editing | Should | MD-038, MN-023 |
| FR-041 | Discover "One at a time" with People, Circles and Events rows | Should | MD-039, MN-024 |
| FR-042 | Landing page for signed-out visitors *(2026-12-07)* | Should | NFR-009, MN-008 |

### 5. Non-Functional Requirements

| ID | Requirement | Trace |
|----|-------------|-------|
| NFR-001 | Security: every read and write is authorized on the server against a session-derived actor; actor ids sent by the client are ignored | MN-011, MP-001 |
| NFR-002 | Privacy: API responses include only the fields the viewer may see; contact fields and private pair data are never sent to clients that are not authorized | MN-002, MN-006 |
| NFR-003 | AI cost and latency: suggestions are on demand, bounded (MC-002), and have an rpm and spend cap | MC-001–MC-004 |
| NFR-004 | Reliability: suggestion failure degrades to filter discovery without blocking any other flow | MC-005 |
| NFR-005 | AI determinism: low temperature and memory=False, as in the CrewAI adapter; model, temperature and token limits recorded in Audit | MP-003 |
| NFR-006 | AI observability: the prompt trace and suggestion outputs are logged under `project-context/2.build/logs` with personal data limited to synthetic records. (v1.3) AI prep is stricter: app logs and traces keep ids, source types, drop codes, cost and latency, never note text or prep text; eval runs on the synthetic gold set may log content | MP-003, MP-009 |
| NFR-007 | Usability: a responsive web UI for phone and desktop widths; empty, loading and error states for each flow; accessibility to WCAG 2.1 AA baseline | Module 3 criteria |
| NFR-008 | Auditability: admin event decisions and reports are stored with actor and timestamp | MP-002 |
| NFR-009 | Data labelling: synthetic data and self-reports are labelled as such in the UI and metrics | MP-005, MP-006 |
| NFR-010 | Image handling: uploads go through server-side authorization and validation; storage choice and limits are the SAD's; only same-origin or allow-listed image addresses are served | MD-032, MN-022 |
| NFR-011 | Map accessibility and weight: all map content is reachable by keyboard in the list; 3D code loads only when shown; nothing moves under reduced motion | MD-038 |

### 6. Constraints

- **Technology**: the generated runtime is CrewAI (`AAMAD_TARGET_RUNTIME=crewai`), with agents and tasks in YAML under `config/`. The draft PRD suggests a responsive web app, a modular monolith and a relational data model; the final stack is `@system.arch`'s decision. No native mobile app and no built-in chat.
- **Budget / timeline**: this is a capstone learning project. The model spend cap and deadline are not given (OQ-01, OQ-08).
- **Integration**: must not integrate with Luma, Meetup, payment providers, booking providers or messaging channels in the MVP. WhatsApp stays outside the app.
- **Data**: synthetic only; no real participant or venue data.

### 7. Assumptions

- "Mock" in the brief means a demo on made-up data with no real users (operator answer, 2026-11-10).
- "Directory" in the brief means the opt-in people directory; circles and events have their own listings.
- An organiser is any user the admin has granted the organiser role; organisers draft events but cannot publish them without admin approval. The draft PRD did not include an admin gate, and the brief adds it.
- The organiser confirming attendance is how someone becomes eligible to reconnect after an event (the draft PRD left this open). This is enough for synthetic data but must be revisited before a real pilot.
- The admin is a single platform role in the MVP, not a per-circle role.
- Circle creation is limited to the admin in the MVP and in v1.3 (operator, 2026-11-21 and 2026-11-29); facilitators creating circles stays parked (OQ-04).
- The MC-002 and MC-003 values are proposed defaults until the operator confirms them.

### 8. Acceptance Criteria

- **AC-001** Given a participant who has not opted in, when any other user loads the directory, discovery results, AI suggestions or an event reconnection list, then that participant does not appear. (MD-002, MN-001)
- **AC-002** Given an approved event that has ended, and A and B both marked attended and opted in for it, when A opens that event's reconnection list, then B appears; and a registered-but-not-attended C does not. (MD-003, MN-007)
- **AC-003** Given A sends B a request, when A or a third party C tries to accept it through the API, then the server returns forbidden; only B can accept or decline. (MD-006, MN-011)
- **AC-004** Given A and B are connected, when only A has granted contact sharing, then neither sees the other's contact details; when both have granted it, both see them; when either revokes, they disappear. (MD-007, MN-002)
- **AC-005** Given A blocked B, when B requests suggestions, filters discovery or sends a request, then A is absent and requests to A are rejected. (MD-008)
- **AC-006** Given an organiser submits an event, when any non-admin, non-organiser user lists events, opens its URL or calls its API, then it is not visible until the admin approves it; after approval it is visible, and the log shows admin, time and decision. (MD-011, MN-005, MP-002)
- **AC-007** Given a request for suggestions, when the crew returns results, then every suggestion is eligible (opted in, not self, not blocked), has a reason that cites a shared field, and no request, membership or event state changes. (MD-005, MN-003)
- **AC-008** Given a user with no faith context or with faith matching turned off, when suggestions are generated, then the model input excludes faith and no reason mentions faith. (MN-004)
- **AC-009** Given the model is unavailable or over budget, when the user requests suggestions, then a clear message appears and filter discovery still returns results. (MC-005)
- **AC-010** Given A and B are in the same circle, or co-host the same event, when A asks for B's private pair data with someone else, then the server returns forbidden. (MN-006)
- **AC-011** Given a circle with a request-then-approve policy, when a user requests to join, then they are not a member until the facilitator approves; leaving removes membership at once. (MD-009)
- **AC-012** Given a venue with an unknown capacity, when shown, then capacity reads "Unknown"; there is no booking or payment action anywhere in the UI or API. (MD-014, MN-009)
- **AC-013** *(amended 2026-11-29)* Given a person logs the same catch-up twice, then the second is refused and no count changes. Given both members log one catch-up each, then the pair counts once as a first catch-up and not as a second. (MD-015, MD-016)
- **AC-043** *(2026-11-29)* Given A and B are connected and B has logged catch-ups, then no response to A, the admin or anyone else contains B's entries, dates, ratings or whether B logged any; only the aggregate funnel counts use them. (MD-015, MN-006)
- **AC-014** The scripted end-to-end journey in MP-004 passes on the seed dataset. (MP-004)
- **AC-015** The AI eval in MP-003 meets its thresholds before release. (MP-003)
- **AC-016** Given a new participant, when they complete onboarding, then they reach a saved profile in ≤ 4 screens, can skip every optional step, and finish with directory consent off unless they turn it on. (MD-018, MN-016)
- **AC-017** Given free text, when the user presses "summarise", then a draft of tags and a summary appears and nothing is saved; when they accept, only the accepted fields are saved and the raw text is deleted. (MD-019, MN-013, MN-015)
- **AC-018** Given free text that mentions faith, health or family, when the assistant drafts fields, then no faith or sensitive tag appears in the draft. (MN-014)
- **AC-019** Given a field set to *matching only*, when another participant views the profile or calls the profile API, then the field is absent; and suggestion-model input contains only MD-021 fields. (MD-020, MD-021)
- **AC-020** Given participant P's *matching only* fields, when the admin views P, then the fields are shown and a view-log entry is written; when facilitator F views P and P is a member of or applicant to F's circle, then the same applies; when F views a non-member, or any organiser views P, then the fields are absent. (MD-022)
- **AC-021** Given an approved past event and a participant who never registered, when they tap "I was there", then their status is `claimed` and they see no attendee list; when the organiser approves, then they can opt in and see the list; when the organiser declines, then nothing is revealed. (MD-023, MN-017)
- **AC-022** Given an event code, when a participant enters it within 7 days after the event ends, then attendance is `confirmed` at once; when the code is wrong, expired or disabled, then nothing changes and a clear message is shown; the sixth wrong attempt within an hour is refused. (MD-024)
- **AC-023** Given an organiser creates an event dated in the past, then it enters the admin queue like any other event and is invisible until approved. (MD-025, MD-011)
- **AC-024** Given A wrote notes about B, when B, the admin, a facilitator, a host or a forged actor calls any journal endpoint for them, then the server returns not-found. (MD-026, MN-018)
- **AC-025** Given notes exist, when suggestions, Discover and metrics run, then model input, order and counts equal those of the same data without notes. (MN-018)
- **AC-026** Given A and B are connected and both have notes, when A removes the connection, then A's notes are gone, contact sharing is off both ways, no message is sent, and B's notes are read-only under *Past connections* with no live profile and no prep until B deletes them. (MD-027)
- **AC-027** Given A has notes about B, when A blocks B, then A's notes are hidden, left out of the export and the reflection, and prep is off; when A unblocks B, they show again. Given B blocked A, then A keeps A's own notes, AI prep returns the same "not available" message as any other failure, and nothing reveals the block. (MD-027, MD-008)
- **AC-028** Given an export, then it contains none of the items MD-030 excludes, and the warning appears first. (MD-030)
- **AC-029** Given prep consent for B is off, when A calls the prep endpoint directly, then no model call is made and the request is refused; turning consent for C on does not enable B. (MD-031)
- **AC-030** Given two synthetic pairs that differ only in events or circles that B has not shared with A, then the prep model input is identical. Given B withdraws the reconnect opt-in, then the next prep omits that event. (MN-019, MN-020)
- **AC-031** Given no shared events or circles, then prep says nothing about events or circles. Given A's note mentions an event, then it appears only as a marked quote from A's note. (MN-020, MN-021)
- **AC-032** Given B's faith is public but B's matching opt-in is off, then the faith field is absent from prep input. (MN-019, MN-004)
- **AC-033** Given the model is unavailable, over budget, or a check fails, then A sees the template card with a plain message. (MC-007, MD-028)
- **AC-034** The MP-009 bars are met before AI prep is released, and the MP-010 comparison is recorded. (MP-009, MP-010)
- **AC-035** Given a published event, when its organiser uploads a new cover, then the event stays published with its current cover, registrations do not change, and the new cover appears only after the admin approves it. (MD-032)
- **AC-036** Given a file over 5 MB, a disguised file type, or no attestation, then the upload is refused; given a photo with location data, then the served file has none. (MN-008, MN-022)
- **AC-037** Given a reported circle cover, when the admin removes it, then the generated cover shows and the removal is logged. (MD-032)
- **AC-038** Given an event with no category, then it cannot be submitted; filtering by a category returns only that category. (MD-034)
- **AC-039** Given the only facilitator of a circle, when they try to step down, then it is refused; after a nominee accepts, they can step down and leave, and their MD-022 access ends at once. A nominee who has not accepted has no staff access. (MD-035)
- **AC-040** Given a submitted resource, when another participant lists, opens or calls it before approval, then it is not found; after approval it appears, and the decision is logged. A non-admin cannot approve, pick, or edit concepts. (MD-036, MD-037)
- **AC-041** Given a relation whose quote is not in the resource's summary, then it cannot be approved. The map has no person node. (MD-038, MN-023)
- **AC-042** Given "Not now" on a card, then no request is sent and nothing is stored; the next visit shows the card again. The Events row lists only approved upcoming events, and Suggest does not reorder it. (MD-039, MN-024)
- **AC-044** *(2026-12-07)* Given a signed-out visitor at `/`, then they see the landing page with a way to sign in, and it calls no API and shows only synthetic people from the avatar gallery, with the demo label (NFR-009). Given a signed-in person at `/`, then they go to Discover. Anything not built (the 1:1 walk) is either absent or marked "Coming soon". With reduced motion requested, nothing drifts or flies. (FR-042)

### 9. Out of Scope / Future Work

- Real users, real attendee data, consent and retention flows, production authentication (PRD-v0 S01, S09, S10 become gates for a later real pilot).
- Venue booking requests, reservations and payments (PRD-v0 V02–V04); user-submitted venues.
- Built-in chat; outbound email, SMS or WhatsApp; promotional communications.
- External connectors (Luma, Meetup, social platforms).
- Automated recurring events or circles; waitlists and capacity allocation.
- Business coaching or mentorship features and a mentoring marketplace (MRD-v0 §6 needs separate evidence).
- Autonomous matchmaking (the AI acting without the user); background or bulk AI runs.
- Native mobile apps; microservices.
- (v1.3) Uploaded profile photos or faces; account deletion; contact details in the journal export; prep for several people or for a whole event; stored prep; AI image screening; an editor role separate from the admin; a "changing career" profile stage; real or linked resources; model-assisted concept extraction (candidate: the operator's LLM-wiki structure after Karpathy, not specified here); the "What do you need right now?" chooser; WhatsApp as a contact channel; facilitators creating circles; blocking admin self-approval; hiding Join from the admin.
- (2026-12-07) Fractional workers and people in career transition as audiences; 1:1 walk-and-talk invitations (PRD OQ-21, OQ-22).
- The owner-run manual demand experiment (MRD-v0 §5). It is valid but sits outside the app build, and no agent is authorised to contact anyone.

## Sources

- Operator brief in chat, 2026-11-10: title, users (seasoned, new, aspiring entrepreneurs), the job (connect after an in-person event, find circles), the mock scope (directory, discovery tool, connection and circles), and the human gate (admin approves any event).
- Operator elicitation answers, 2026-11-10: audience = all entrepreneurs, faith optional; venue directory in scope, booking deferred; AI suggests matches; synthetic data only.
- `project-context/1.define/MRD-v0.md` (owner draft, 2026-11-08): the problem, organiser observations, hypotheses H1–H5, alternatives, and the demand-experiment design.
- `project-context/1.define/PRD-v0.md` (owner draft, 2026-11-08): roles, journeys P01–P06, C01–C05, E01–E07, V01–V04, safeguards S01–S10, funnel contract, and scenarios T01–T12.
- Operator decisions and interview answers, 2026-11-29 (v1.3): listed in `prd.md` §10.
- `aamad.config.yml` (project.mode greenfield, runtime crewai); `.claude/rules/adapter-crewai.md`.

## Assumptions

- The faith-centred framing in the drafts is replaced by "all entrepreneurs, faith optional"; faith-based circles stay as an option. The drafts' religious-data safeguards (S05, S07) are kept as MN-004 and MN-012.
- The 23 passing tests and the starter code mentioned in PRD-v0 §9 are not in this repo and are not relied on.
- `OPEN-DECISIONS-v0.md` and `SOURCE-MAP-v0.md`, which the drafts reference, are not present in the repo; their contents are unknown.
- The drafts' "invited organiser" model is combined with the brief's admin gate: organisers draft and submit, and the admin publishes.

## Open Questions

- **OQ-01** Model spend: the total capstone budget, the per-request ceiling, and the target latency (MC-003, MC-004).
- **OQ-02** AI eval: how the relevance gold set is built and labelled, and the pass threshold (MP-003). Set before the first run.
- ~~**OQ-03** Matching signals.~~ Resolved 2026-11-14: fields listed in MD-021. Weighting is left to the suggestion prompt and is measured by the MP-003 eval.
- ~~**OQ-01** Model spend.~~ Resolved 2026-11-14: US$20 total for the capstone; ≤ US$0.05 per suggestion request. Latency target stays the proposed p95 ≤ 15 s.
- ~~**OQ-02** Eval threshold.~~ Resolved 2026-11-14: ≥ 80% agreement with a hand-labelled set of synthetic profiles modelled on public patterns, never copied from real individuals.
- **OQ-12** The code window (7 days after the event) and the attempt limit (5 per hour) are proposed values; confirm or adjust.
- ~~**OQ-11** Who sees *matching only* fields?~~ Resolved 2026-11-14: the suggestion model, the admin, and circle facilitators for their own members and applicants (MD-022). Organisers have no access.
- **OQ-04** Circle creation rights, admission policy defaults, capacity, and facilitator powers.
- **OQ-05** Can users see public events without logging in, and should events be public or invite-only (PRD-v0 E04)?
- **OQ-06** Request expiry and retry policy, and what the sender sees after a decline (PRD-v0 T04, T05).
- **OQ-07** Circle success criterion (return visits plus a usefulness signal; the wording is unresolved, PRD-v0 §3).
- **OQ-08** Capstone deadline and demo format.
- **OQ-09** ~~Rewrite the MRD for all entrepreneurs, or keep it faith-centred?~~ Resolved 2026-11-10: widen to all entrepreneurs, with the existing HK faith-centred community as the beachhead (see `mrd.md`).
- **OQ-10** What can the admin do with a report (for example suspend, hide or contact the user) in the synthetic MVP?
- **OQ-13 to OQ-20** (v1.3): see `prd.md` Open Questions.

## Audit

- 2026-11-10 — persona: `product-mgr` — action: `*elicit-requirements` — output: `project-context/1.define/system-description.md` — runtime resolved: `crewai` (env `AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml`) — mode: greenfield — no application pattern selected — Prompt Trace omitted: this is a Define-phase artifact, not a runtime output.
- 2026-11-10 — persona: `product-mgr` — action: quality pass — clarified MD-006 wording; marked OQ-09 resolved.
- 2026-11-14 — persona: `product-mgr` — action: `*elicit-requirements` (onboarding update) — added MD-018 to MD-021, MN-013 to MN-016, MC-006, MP-007, FR-022 to FR-024, AC-016 to AC-019; resolved OQ-01, OQ-02 and OQ-03; added OQ-11. Source: operator answers 2026-11-14.
- 2026-11-14 — persona: `product-mgr` — action: `*elicit-requirements` (update) — OQ-11 resolved: added MD-022 and AC-020; clarified MD-020 and AC-019.
- 2026-11-15 — persona: `product-mgr` — action: `*elicit-requirements` (update) — late attendance: added MD-023 to MD-025, MN-017, FR-025 to FR-027, AC-021 to AC-023 and OQ-12; revised MD-003. Source: operator decisions 2026-11-15 (claim plus event code, and past-dated events).
- 2026-11-29 — persona: `product-mgr` — action: `*elicit-requirements` (update for PRD v1.3) — added MD-026 to MD-039, MN-018 to MN-025, MC-007, MC-008, MP-008 to MP-012, FR-028 to FR-041, NFR-010, NFR-011, AC-024 to AC-042; amended MD-015, MN-008, MN-015, MC-001 and NFR-006; MN-004 kept unchanged. Source: operator decisions and 24 interview answers, 2026-11-29. Run in the main session as the persona (the interview needs the operator); model: claude-opus-5-5; no application pattern selected; Prompt Trace omitted: Define-phase artifact.
- 2026-11-29 — persona: `product-mgr` — action: `*elicit-requirements` (update) — MD-033, MN-008, MN-025 and FR-035 changed to illustrated avatars (operator).
- 2026-11-29 — persona: `product-mgr` — action: `*elicit-requirements` (operator change: catch-up log, "go with B") — MD-015 and AC-013 amended, AC-043 added. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`. Approval `pending`; no code changed.
- 2026-11-29 — operator approved the catch-up log in chat with one change: "No" is dropped, so an entry always means "we met" — MD-015, AC-013 — persona: `product-mgr`.
- 2026-12-07 — persona: `product-mgr` — action: `*elicit-requirements` (operator change: landing page) — FR-042 and AC-044 added; future audiences and walk-and-talk added to §9. Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`. Approval `pending`; no code changed.
- 2026-12-07 — operator approved FR-042 and AC-044 in chat — persona: `product-mgr`.
