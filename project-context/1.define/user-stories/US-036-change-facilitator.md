# US-036 — Change or add a circle's facilitator

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 3; FR-037)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-036

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-036
- **Title**: Change or add a circle's facilitator
- **Priority**: Should
- **Persona**: Admin and Circle facilitator

### 2. Narrative

As the admin, I want to nominate another facilitator; as a facilitator, I want to hand over, so that I can leave my circle.

### 3. Acceptance Criteria

1. Only the admin can nominate; the nominee has no facilitator powers until they accept, and can decline (AC-039).
2. Given the only facilitator, when they try to step down or the admin tries to remove them, then it is refused with the reason (AC-039).
3. Given another facilitator remains, when one steps down or is removed, then they become an ordinary member and can leave.
4. *Matching only* access (MD-022) starts on acceptance and ends at once on stepping down or removal, checked by direct API calls.
5. Every nomination, acceptance, decline, step-down and removal is logged with actor and time.

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 3. Nominate, accept, decline, step down, remove.
- **Deferred**: Facilitators creating circles; facilitators nominating.

### 5. Traceability

- **PRD Anchors**: FR-037, MD-035, MD-022, MP-011, AC-039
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
