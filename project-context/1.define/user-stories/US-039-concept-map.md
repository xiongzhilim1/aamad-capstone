# US-039 — See how resources and ideas relate

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 5; FR-040)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-039

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-039
- **Title**: See how resources and ideas relate
- **Priority**: Should
- **Persona**: Participant and Admin

### 2. Narrative

As a participant, I want to see how resources and ideas connect, as a map or a list, so that I can find the next useful thing.

### 3. Acceptance Criteria

1. The 2D map is the default, and a list with the same content is one tap away; everything in the map can be reached by keyboard in the list (NFR-011).
2. Only the admin can add concepts and relations; a resource-to-concept relation whose quote is not verbatim in the summary cannot be approved (AC-041).
3. If a resource's summary changes so that a quote no longer matches, the relation leaves the map until it is re-approved.
4. No node, edge or count derives from a person (AC-041, MN-023).
5. The 3D view is a small inset with Pause, starts paused under reduced motion, is absent on phones, and its code loads only when shown.
6. Selecting a resource or concept shows its relations and the quoted evidence.
7. Keyboard, screen-reader and dark-mode checks are recorded (MP-012).

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 5. Map, list, admin editing by hand.
- **Deferred**: Model-assisted extraction (LLM-wiki candidate).

### 5. Traceability

- **PRD Anchors**: FR-040, MD-038, MN-023, NFR-011, MP-012, AC-041
- **Related SFS**: to be created by `@system.arch` (`project-context/1.define/sfs/`)

## Sources

- `project-context/1.define/prd.md` (v1.3)
- `project-context/1.define/system-description.md`

## Assumptions

- Synthetic data only; no real users (MN-008).
- Defaults are those accepted by the operator on 2026-11-29 (prd.md Assumptions).

## Open Questions

- OQ-19: the starting concept list.

## Audit

- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` — runtime resolved: `crewai`
- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` (operator change) — slice number follows the new v1.3 build order (prd.md §4).
