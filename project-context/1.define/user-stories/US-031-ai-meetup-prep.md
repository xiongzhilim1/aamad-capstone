# US-031 — Get AI help to prepare for a meet-up

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 4; FR-033)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-031

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-031
- **Title**: Get AI help to prepare for a meet-up
- **Priority**: Should
- **Persona**: Participant

### 2. Narrative

As a participant, I want help preparing to meet one person I have turned AI prep on for, so that the conversation picks up where it should.

### 3. Acceptance Criteria

1. Prep consent is off for every connection by default; turning it on shows what is sent to the model; it can be turned off at any time.
2. Given consent for B is off, when I call the endpoint directly, then no model call is made and the request is refused; consent for C does not enable B (AC-029).
3. The model input holds only the MN-019 sources; two pairs that differ only in what B has not shared with me give identical input, and when B withdraws a reconnect opt-in, the next prep omits that event (AC-030).
4. With no shared events or circles, nothing is said about them; my note about an event appears only as a marked quote (AC-031).
5. B's faith is in the input only when it is public and B's matching opt-in is on (AC-032).
6. When the model is unavailable, over budget or fails a check, I see the template card with a plain message (AC-033); if B blocked me, the message is the same.
7. The result is labelled as AI, is not stored, and changes no data; I can copy parts into my notes.
8. Text in B's public profile cannot change the rules or reveal other data (MP-009 injection bar).
9. App logs and traces hold no note text or prep text (NFR-006).
10. Cost ≤ US$0.05 and p95 ≤ 15 s per request; the 11th request in an hour is refused.
11. It is released only when every MP-009 bar passes and the MP-010 comparison is recorded (AC-034); otherwise only US-028 ships.

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 4. One connection per request, on a press.
- **Deferred**: Several people or an event; stored prep; an agent version in production.

### 5. Traceability

- **PRD Anchors**: FR-033, MD-031, MN-003, MN-004, MN-019, MN-020, MN-021, MC-007, MC-008, MP-009, MP-010, AC-029 to AC-034
- **Related SFS**: to be created by `@system.arch` (`project-context/1.define/sfs/`)

## Sources

- `project-context/1.define/prd.md` (v1.3)
- `project-context/1.define/system-description.md`

## Assumptions

- Synthetic data only; no real users (MN-008).
- Defaults are those accepted by the operator on 2026-11-29 (prd.md Assumptions).

## Open Questions

- OQ-18: output shape and blind-rating procedure.
- OQ-14: the console spend check precedes the first eval (MC-008).

## Audit

- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` — runtime resolved: `crewai`
- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` (operator change) — slice number follows the new v1.3 build order (prd.md §4).
