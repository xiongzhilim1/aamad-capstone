# US-021 — Log a catch-up after connecting

**Revision 2026-11-29: `approved` by the operator.** It replaces the fixed first and second report. An entry always means "we met"; there is no "we didn't meet" entry.

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 Functional Requirements
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-021

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-021
- **Title**: Log a catch-up after connecting
- **Priority**: Should
- **Persona**: Connected pair of participants

### 2. Narrative

As a member of a connected pair, I want to log each time we meet up, so that I remember when we met and how it went, and the product can learn whether connections turn into relationships.

### 3. Acceptance Criteria

1. Only members of an accepted pair can log, and an entry holds only one date and an optional rating from 1 to 5; no conversation content.
2. I can log more than two catch-ups, and edit or delete each of mine. There are at most 100 entries per person per connection, and a date cannot be in the future.
3. A second entry of mine for the same date is refused with a plain message and changes no count (AC-013).
4. Only I see my entries. The other person, the admin and everyone else never receive them, or learn whether I logged any (AC-043).
5. The funnel's first and second catch-up use, for each pair, the higher of the two people's counts; ending a connection does not lower it (US-027 AC8).
6. Meet-ups reported with the earlier form are kept; reports that we did not meet are dropped.

### 4. Scope Notes

- **In Scope for MVP**: Log, edit and delete one's own entries.
- **Deferred**: Reminders to report; verification.

### 5. Traceability

- **PRD Anchors**: FR-019, MD-015, AC-013, AC-043
- **Related SFS**: to be created by `@system.arch` (`project-context/1.define/sfs/`)

## Sources

- `project-context/1.define/prd.md`
- `project-context/1.define/system-description.md`
- `project-context/1.define/PRD-v0.md` (owner draft, where cited)

## Assumptions

- Synthetic data only; no real users (MN-008).
- See PRD Assumptions for organiser-confirmed attendance and circle creation rights.
- Inferred, not in the PRD: the limit of 100 entries, and "no future date".

## Open Questions

- Usefulness check wording (PRD-v0 §3, unresolved).

## Audit

- 2026-11-10 — persona: `product-mgr` — action: `*create-stories` — runtime resolved: `crewai`
- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` (operator change: catch-up log). Run in the main session as the persona; model: claude-opus-5-5; runtime resolved: `crewai`. Approval `pending`; no code changed.
- 2026-11-29 — operator approved the catch-up log in chat with one change: "No" is dropped, so an entry always means "we met" — persona: `product-mgr`.
