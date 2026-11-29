# US-027 — Remove a connection

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 1; FR-029)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-027

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-027
- **Title**: Remove a connection
- **Priority**: Must
- **Persona**: Participant

### 2. Narrative

As a participant, I want to end a connection privately, so that I am no longer linked to someone and my notes about them are gone.

### 3. Acceptance Criteria

1. Given a connection, when I choose Remove, then a warning says that my notes about the person will be deleted, contact sharing ends both ways and it cannot be undone; cancelling changes nothing.
2. Given I confirm, then my notes and open items about them are deleted, neither of us sees the other's contact details from the next request onward, and no message is sent (AC-026).
3. Given the other person has notes about me, then those become read-only under *Past connections*, with my display name and dates only, no live profile and no prep, until they delete them (AC-026).
4. Only a member of the pair can remove it; anyone else gets not-found.
5. Given I block someone, then my notes about them are hidden, left out of export and the reflection, and prep is off; unblocking shows them again (AC-027).
6. Given someone blocked me, then I keep my own notes and nothing in the journal or prep reveals the block (AC-027).
7. Given a removed pair connects again through a new request, then kept notes stay under *Past connections* and deleted notes do not return.
8. Removing a connection does not lower past funnel counts.

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 1. Remove, Past connections, hide on block.
- **Deferred**: Account deletion; undo.

### 5. Traceability

- **PRD Anchors**: FR-029, MD-027, MD-008, MP-008, AC-026, AC-027
- **Related SFS**: to be created by `@system.arch` (`project-context/1.define/sfs/`)

## Sources

- `project-context/1.define/prd.md` (v1.3)
- `project-context/1.define/system-description.md`

## Assumptions

- Synthetic data only; no real users (MN-008).
- Defaults are those accepted by the operator on 2026-11-29 (prd.md Assumptions).

## Open Questions

- None specific to this story.

## Audit

- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` — runtime resolved: `crewai`
