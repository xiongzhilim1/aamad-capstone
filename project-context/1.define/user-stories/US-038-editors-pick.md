# US-038 — Mark and find Editor's picks

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 5; FR-039)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-038

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-038
- **Title**: Mark and find Editor's picks
- **Priority**: Should
- **Persona**: Admin and Participant

### 2. Narrative

As the admin, I want to feature good resources, so that participants find them first.

### 3. Acceptance Criteria

1. Only the admin can set or clear an Editor's pick, and only on an approved resource.
2. The label appears on lists, details and the map in words, not colour alone.
3. Filtering by Editor's pick returns only picks.
4. There are no likes, view counts or popularity order.

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 5. Label and filter.
- **Deferred**: Ranking.

### 5. Traceability

- **PRD Anchors**: FR-039, MD-037, AC-040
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
- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` (operator change) — slice number follows the new v1.3 build order (prd.md §4).
