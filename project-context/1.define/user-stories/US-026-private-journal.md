# US-026 — Keep private notes about a connection

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 1; FR-028)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-026

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-026
- **Title**: Keep private notes about a connection
- **Priority**: Must
- **Persona**: Participant

### 2. Narrative

As a participant, I want to keep private notes and open items about each person I am connected with, so that I remember what matters to them when we meet again.

### 3. Acceptance Criteria

1. Given a connection, when I add, edit, complete or delete a note or open item, then the change is saved on the server and shown when I sign in again.
2. Given I wrote notes about B, when B, the admin, a facilitator, a host or a forged actor calls any journal endpoint for them, then the server returns not-found (AC-024).
3. Given notes exist, when suggestions, Discover and metrics run, then model input, order and counts equal those of the same data without notes (AC-025).
4. Given I delete a note or item, then it is absent from every API response and export.
5. A note over 4,000 characters or a 51st open item for one connection is refused on the server with a plain message, and my text is not lost.
6. The journal says who can see it, in words that are true for notes stored on a server (OQ-15); there is no content notice.
7. I can write notes only about someone I am connected with.

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 1. Notes and open items per accepted connection; delete at any time; length limits.
- **Deferred**: Account deletion; content scanning or warnings; sharing a note.

### 5. Traceability

- **PRD Anchors**: FR-028, MD-026, MN-018, MP-008, AC-024, AC-025
- **Related SFS**: to be created by `@system.arch` (`project-context/1.define/sfs/`)

## Sources

- `project-context/1.define/prd.md` (v1.3)
- `project-context/1.define/system-description.md`

## Assumptions

- Synthetic data only; no real users (MN-008).
- Defaults are those accepted by the operator on 2026-11-29 (prd.md Assumptions).

## Open Questions

- OQ-15: protection of notes at rest, and the privacy wording.

## Audit

- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` — runtime resolved: `crewai`
