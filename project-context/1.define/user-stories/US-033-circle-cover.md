# US-033 — Upload or report a circle cover

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 3; FR-034)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-033

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-033
- **Title**: Upload or report a circle cover
- **Priority**: Should
- **Persona**: Circle facilitator, Admin and Participant

### 2. Narrative

As a facilitator, I want to give my circle a cover; as any signed-in user, I want to report one that is not appropriate.

### 3. Acceptance Criteria

1. Only the circle's facilitator or the admin can upload; the cover shows at once.
2. The upload rules of US-032 AC6 apply (AC-036).
3. Any signed-in user can report a circle cover; the report appears in the admin view.
4. Given a reported cover, when the admin removes it, then the generated cover shows and the removal is logged (AC-037).

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 3. Upload, report, remove.
- **Deferred**: Approval before a circle cover shows.

### 5. Traceability

- **PRD Anchors**: FR-034, MD-032, MN-022, MP-011, AC-036, AC-037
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
