# US-035 — Give an event a category and filter by it

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 3; FR-036)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-035

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-035
- **Title**: Give an event a category and filter by it
- **Priority**: Should
- **Persona**: Organiser and Participant

### 2. Narrative

As an organiser, I want to say what format my event has, so that participants can find the kind they want.

### 3. Acceptance Criteria

1. An event has exactly one of: networking, workshop, talk or panel, meal or coffee, circle gathering, social, other.
2. Given no category, then the event cannot be submitted (AC-038).
3. Filtering the Events list by a category returns only that category (AC-038); no match shows an empty state with a clear-filter action.
4. Every existing event has a category after the migration or seed.
5. No category describes faith, and cover tone and motif stay independent of it.

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 3. One format category per event.
- **Deferred**: Topic categories; several per event.

### 5. Traceability

- **PRD Anchors**: FR-036, MD-034, MP-011, AC-038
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
