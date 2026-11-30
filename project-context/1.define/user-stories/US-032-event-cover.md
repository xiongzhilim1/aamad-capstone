# US-032 — Upload an event cover

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 3; FR-034)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-032

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-032
- **Title**: Upload an event cover
- **Priority**: Should
- **Persona**: Organiser and Admin

### 2. Narrative

As an organiser, I want to give my event a real cover, so that it looks inviting; as the admin, I want to see every event cover before others do.

### 3. Acceptance Criteria

1. Only the event's organiser can upload; co-hosts and others are refused on the server.
2. A first cover is approved together with the event.
3. Given a published event, when I upload a new cover, then the event stays published with its current (or generated) cover, registrations do not change, and the new cover shows only after the admin approves it (AC-035).
4. A pending cover is visible only to that event's hosts and the admin.
5. A rejected cover leaves the current cover in place, and I see the decision; each decision is logged with actor and time.
6. A file over 5 MB, a disguised type, or a missing attestation is refused; served files carry no location data (AC-036).
7. With no cover, the generated cover shows.

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 3. One cover per event; admin cover queue.
- **Deferred**: AI image screening; editing other fields of a published event.

### 5. Traceability

- **PRD Anchors**: FR-034, MD-032, MN-008, MN-022, NFR-010, MP-011, AC-035, AC-036
- **Related SFS**: to be created by `@system.arch` (`project-context/1.define/sfs/`)

## Sources

- `project-context/1.define/prd.md` (v1.3)
- `project-context/1.define/system-description.md`

## Assumptions

- Synthetic data only; no real users (MN-008).
- Defaults are those accepted by the operator on 2026-11-29 (prd.md Assumptions).

## Open Questions

- OQ-20: image storage and demo reset.

## Audit

- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` — runtime resolved: `crewai`
