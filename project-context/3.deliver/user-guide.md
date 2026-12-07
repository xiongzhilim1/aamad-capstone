# User Guide — Peers & Circles (capstone MVP)

## Context & Instructions
Installation guide and user manual by `@devops.eng` (`*document-user-guide`). It is derived from `setup.md`, `integration.md`, `deploy.md`, `qa.md`, `security.md` and PRD v1.2, and describes only what is built and tested. The online demo is not deployed yet (deploy.md §8); its URL and demo access code are shared by the operator out of band.

## Input Requirements

**PRD**: `project-context/1.define/prd.md` (v1.2)
**setup.md**: `project-context/2.build/setup.md`
**integration.md**: `project-context/2.build/integration.md`
**deploy.md**: `project-context/3.deliver/deploy.md`
**security.md** (optional): `project-context/2.build/security.md`

## User Guide Structure — Generate All Sections Below

### 1. Product Overview

Peers & Circles helps entrepreneurs turn an in-person event into lasting peer connections and ongoing support circles. People choose whether to appear in a directory, reconnect privately with others who attended the same event, ask to connect with mutual consent, share contact details only when both sides agree, and join circles. Organisers submit events, and an admin approves every event before it is visible. Two AI helpers are included: **Suggest** proposes people and circles with a short reason for each, and **Summarise** drafts profile tags from your own words. Both are drafts you review; the AI never saves anything or decides who can see what.

It is for the capstone demo audience (the course instructor and invited viewers), playing synthetic personas: participants at three stages (seasoned, new, thinking of starting), an organiser, facilitators and an admin.

**MVP limitations and known gaps**
- **Synthetic data only.** Every person, event and venue is made up (labelled on every screen). There are no real users and no real sign-up.
- Sign-in is a **demo access code plus a persona picker**, not real accounts. Anyone with the code can choose any persona, including the admin.
- No chat, notifications, email, booking or payments. Contact details are shown in the app only after both people agree to share.
- AI help is capped by a total budget for the demo; when it is used up, Suggest and Summarise switch to their manual alternatives.
- Tested in Chromium (Chrome and Edge). Safari and Firefox were not tested (qa.md G-04). Screen-reader use was not tested (qa.md G-02).
- Some rarer screens (for example venue editing) were not exercised in the UI tests, although their server rules are tested (qa.md G-03).

### 2. Prerequisites

**To use the online demo**: a current Chromium-based browser (Chrome or Edge) on a phone, tablet or laptop; the demo URL and the demo access code from the operator.

**To run it locally** (developers):
- macOS or Linux, Docker Desktop (for Postgres 16), Node.js 24 (24.19.0 used), Python 3.12 with uv 0.13.7.
- Optional: an Anthropic API key for the AI helpers. Without it, both helpers return their fallback, which costs nothing.
- Environment variable **names** (values never committed): backend `ANTHROPIC_API_KEY`, `DATABASE_URL`, `SESSION_SECRET`, `DEMO_ACCESS_CODE`, `JOURNAL_KEYS`, `ALLOWED_ORIGINS`, `AI_SPEND_CAP_USD`, `AI_MODEL_SUGGEST`, `AI_MODEL_ASSIST`, `AAMAD_TARGET_RUNTIME` (`crewai`), `AI_EFFORT`, `COOKIE_SECURE`, `TRACE_LOG_DIR` (`backend/.env.example`); frontend `BACKEND_URL`, `NEXT_PUBLIC_API_MODE` (`frontend/.env.example`).

### 3. Installation

**Local install** (from `setup.md` §5):

1. Copy the env examples: `cp backend/.env.example backend/.env` and `cp frontend/.env.example frontend/.env.local`. In `backend/.env`, set `DEMO_ACCESS_CODE` (any code you will type at sign-in), `SESSION_SECRET` and `JOURNAL_KEYS` (`echo "1:$(openssl rand -base64 32)"`; the backend won't start without it); add `ANTHROPIC_API_KEY` only if you want real AI answers. On Safari set `COOKIE_SECURE=false` for plain-http local use.
2. Install: `cd frontend && npm install`, then `cd backend && uv sync`.
3. Start the database: `docker compose up -d db` (Postgres on :5432).
4. Create the schema and the synthetic data: `cd backend && uv run alembic upgrade head && uv run python -m app.seed`.
5. Start the backend: `cd backend && uv run uvicorn app.main:app --reload --port 8000`.
6. Start the frontend:
   - UI only, with a built-in mock API: `cd frontend && npm run dev` (http://localhost:3000; the mock access code is `demo`).
   - Against the real backend: `cd frontend && NEXT_PUBLIC_API_MODE=live BACKEND_URL=http://localhost:8000 npm run build && NEXT_PUBLIC_API_MODE=live BACKEND_URL=http://localhost:8000 npx next start -p 3000`. `BACKEND_URL` is fixed at build time, so rebuild after changing it.

**Configuration notes**: `aamad.config.yml` selects the `crewai` runtime. Keep `AI_SPEND_CAP_USD` at or below the agreed budget (the online demo uses 17). Reseeding with `python -m app.seed --reset` restores the demo data and keeps the AI spend log, and deletes every journal note; `--wipe-traces` also clears the spend log and should not be used on a shared database.

**Verify**: `curl http://localhost:8000/healthz` returns `{"status":"ok"}`; `curl http://localhost:3000/api/healthz` returns the same through the frontend proxy (live mode). The live smoke suite: `cd frontend && DEMO_ACCESS_CODE=<your code> npm run test:live` on a freshly seeded database.

### 4. Getting Started

A first walk through the main journey on the seeded data:

1. **Sign in.** Open the site and choose **Step inside** (or **Sign in**), then enter the demo access code and pick a persona. Start with **Mei** (a new founder who attended the coffee morning and opted in to reconnect). A wrong code shows the server's message; after 10 wrong tries in an hour, the code is refused for an hour from that address.
2. **Discover.** You land on Discover, one person, circle or event at a time (switch to **List** to see them together), with filters (stage, area, interests) and the button **Suggest people and circles for me**. Press it. While it runs you see "Finding people for you…" and can cancel. Results are labelled **Suggested by AI**, each with a "why" reason that names what you have in common. They are suggestions only; nothing is sent until you act.
3. **Connect.** On a person card choose *Ask to connect*. The request waits under Connections → *Waiting on them* until the other person accepts. Contact details appear only when **both** of you choose *Share my contact details*.
4. **Events.** Open Events → **Founders' Coffee Morning** (in the past). Attendees who opted in to reconnect can see each other there. To join late, sign in as **Grace**, open the event, choose *I was there* and enter the event code **CAFE42** (valid for a few days after the seed). Then opt in to reconnect to see the attendee list.
5. **Circles.** Open Circles and ask to join **Founders' Table**. Its facilitator **Felix** approves applicants from the circle's *Applicants* tab.
6. **Admin.** Sign out and pick **Ada (Admin)**. Open Admin → the event queue → approve **Pricing Workshop for New Owners**; it then appears under Events. Admin also has reports, venues, roles, the staff access log and metrics.

Other seeded personas: Olivia (organiser), Chris (co-host, not listed), Ravi (thinking of starting; has asked Mei to connect), Sam and Lily (connected; Sam shares contacts), Nina (not listed; attended and opted in), Ken (listed; blocked by Mei), Dee (faith opted in to matching), Tom (registered but did not attend).

### 5. Everyday Use

| Task | Where | What to expect |
|------|-------|----------------|
| Edit your profile and choose who sees each field | Profile | Each field is *Shown on profile* or *Private: matching* (used for matching and visible to the admin and your own circles' facilitators, never to other participants) |
| Draft tags from your own words | Profile or onboarding → Summarise | A draft of interests, challenges, what you are looking for and a one-line summary. Edit, then *Save these*, or discard. Nothing is saved until you accept; the free text is deleted afterwards. Faith, health and family tags are never drafted; add them yourself if you want |
| Appear in the directory | Profile / onboarding | Off by default. Turning it on lists you for other participants |
| Find people | Discover | Filters always work; Suggest adds AI picks with reasons |
| Reply to requests | Connections → *Needs your reply* | Accept or decline. Only the recipient decides |
| Share or stop sharing contacts | A connection's page | Both must share; you can stop sharing at any time |
| Block or report | A person's card or connection | Block hides you from each other both ways; a report goes to the admin |
| Register for an event | Events → event → Go to registration → Register | Registration is not attendance; the organiser confirms who attended |
| Host an event | Host (organisers) | Draft → submit → admin approves → published. Organisers manage attendance and the event code |
| Facilitate a circle | Circle → Applicants | Approve or decline applicants; facilitators are members of the circles they facilitate |

**How to read AI results and messages**

| You see | Meaning | What to do |
|---------|---------|------------|
| "Suggested by AI · why: …" | A model suggestion that passed the app's checks (eligible person, real shared fields, no private-matching details in the reason) | Decide for yourself; ignore any that do not fit |
| "This didn't work just now. Nothing was lost." | The AI call failed or someone else's request is still running | Use the filters, or try again shortly |
| "This took too long, so we stopped. Nothing was lost." | The AI took more than about 20 seconds | Try again, or use the filters |
| "You've used 10 of these this hour." | The per-person limit of 10 Suggest (or 10 Summarise) per hour | Wait until the time shown, or use the filters / manual tags |
| "AI help is switched off for this demo because its budget is used up." | The demo's total AI budget is spent | Use filters and manual tags; everything else works |
| "There is nobody to suggest yet. Try the filters, or check back later." | Nobody is eligible to suggest (not opted in, blocked, or already connected) | Use the filters |

### 6. Troubleshooting

| Problem | Likely cause | Fix |
|---------|--------------|-----|
| The demo code is refused even though it is right | 10 wrong tries in the last hour from your address | Wait an hour; the operator can restart the backend to clear the counter (deploy.md §8 V-1) |
| "Choose a persona to continue." banner mid-session | The session expired (12 h) or the operator rotated the session secret | Reload; you return to sign-in |
| `CAFE42` says "That code didn't work…" | Wrong code, the code window has ended (a few days after the seed), or 5 wrong tries in the last hour | Check the code; the operator reseeds before the demo (deploy.md §8 A-11) |
| A draft disappeared after a while | The backend restarted; unsaved drafts are kept only in memory | Summarise again |
| Signed in locally on Safari but nothing works | `COOKIE_SECURE=true` over plain http | Set `COOKIE_SECURE=false` in `backend/.env` for local use only |
| Local frontend shows mock data | `NEXT_PUBLIC_API_MODE` not `live` at build time | Rebuild with `NEXT_PUBLIC_API_MODE=live BACKEND_URL=…` |
| 500 "Something went wrong on our side. Nothing was lost; please try again." | The database was unreachable | Check `docker compose ps` (local) or the Supabase project status (online) |

**Where to find logs**: local backend output in the uvicorn terminal; per-request AI traces (ids and counts only) in `project-context/2.build/logs/model-traces.jsonl` locally and in the `model_traces` table everywhere. Online: Railway deploy logs for the backend (`railway logs`), Vercel build and function logs for the frontend, and `deploy/sql/ai-health.sql` for AI spend and health. Every API error shows a `trace_id` (also the `x-trace-id` response header) to match against logs.

### 7. Deployment Notes (operators)

- Full runbook: `project-context/3.deliver/deploy.md` §8, split into operator actions (account sign-ups, secrets, the Anthropic spend limit, the Supabase Data API switch) and agent actions (promotion, migrations, seeding, smoke tests, alert watching). Hosting: Vercel (frontend), Railway in Singapore (backend container), Supabase Postgres in Singapore.
- Production deploys only from the `production` branch, moved forward by the manual `promote` workflow after CI passes. The minimum deploy commit is `14f39a8`.
- Reseed the online database once on the evening of Fri 27 Nov (HKT) so the demo data and `CAFE42` are fresh for 28–29 Nov.
- **Rollback overview**: redeploy the previous backend deployment in Railway and use Instant Rollback in Vercel; to switch only AI off, remove `ANTHROPIC_API_KEY`; to end every session, rotate `SESSION_SECRET`; to restore the data, run `python -m app.seed --reset` (keeps the AI spend log, deletes journal notes). Details in deploy.md §7.

## Sources

- `project-context/1.define/prd.md` v1.2 (§1, MVP scope, MN-008, MN-009).
- `project-context/2.build/setup.md` (§2, §4, §5), `integration.md` (§1 to §4), `qa.md` (§5.3, §8 G-02 to G-04), `security.md` (AR-1, SEC-006), `frontend.md`, `backend.md` (§9).
- `project-context/3.deliver/deploy.md` (§3, §5, §7, §8).
- Code read for exact wording: `backend/app/ai/controls.py` (`MESSAGES`), `backend/app/seed.py` (personas, `CAFE42`), `frontend/app/(app)/discover/discover.tsx` (Suggest button label), `backend/app/api/routes/session.py`.

## Assumptions

- The online demo will run the seeded dataset at the deploy commit; persona names and blurbs are from `backend/app/seed.py` at `14f39a8`.
- The online URL, demo code and dates are given by the operator; none is written here.
- UI wording quoted here matches the code read on 2026-11-23; minor copy changes after that are not reflected.
- Local instructions assume the developer is not reusing the operator's running stack.

## Open Questions

- Should viewers get a one-page printed or slide version of §4 for the demo? Not in scope of this artifact.
- Safari and Firefox support for the online demo is untested (qa.md G-04); state "use Chrome or Edge" in the invitation?

## Audit

- 2026-11-23T13:40Z — persona: `devops-eng` — action: `*document-user-guide` — output: `project-context/3.deliver/user-guide.md` (temp file then rename) — runtime resolved: `crewai` (`AAMAD_TARGET_RUNTIME`, matches `aamad.config.yml`) — model calls: 0 — no application code changed, nothing committed.
- 2026-11-29 — operator-approved `sync-docs` from `frontend-eng`: event registration path. Source: `frontend/app/(app)/events/[id]/event.tsx`.
- 2026-11-29 — persona: `backend-eng` — action: `sync-docs` — operator approved all 12 descriptive updates for PRD v1.3 slice 1 (journal, `JOURNAL_KEYS`, migration `0004`).
- 2026-11-29 — persona: `frontend-eng` — action: `sync-docs` (operator-approved) — limitation line about untested screens. Source: `frontend/tests/journal.spec.ts`.
- 2026-11-30 — persona: `frontend-eng` — action: `sync-docs` (operator-approved) — limitation line. Source: `frontend/tests/catch-ups.spec.ts`.
- 2026-11-30 — personas: `backend-eng`, `frontend-eng` — action: `sync-docs` — operator approved all six items for slice 2 (migration `0006`, test count, `card-actions.tsx`, Discover opens on One at a time). Spec drift left for `@system.arch`: `sad.md` status line and `users.avatar`.
- 2026-12-07 — persona: `frontend-eng` — action: `sync-docs` (operator-approved, landing page) — the sign-in step now starts from the landing page. Spec drift: OQ-UX14 (AC-044 "calls no API" vs the session check), reported in ux.md.
