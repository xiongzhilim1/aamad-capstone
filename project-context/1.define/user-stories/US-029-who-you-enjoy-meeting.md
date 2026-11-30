# US-029 — See who I enjoy meeting

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 1; FR-031)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-029

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-029
- **Title**: See who I enjoy meeting
- **Priority**: Should
- **Persona**: Participant

### 2. Narrative

As a participant, I want to see patterns in my own ratings and notes, so that I can choose how to spend my time.

### 3. Acceptance Criteria

1. The reflection uses only my own ratings, check-ins, note counts and open items, and the public tags of people I rated (MD-029).
2. Only I can see it; any other user, including the admin, gets not-found.
3. Blocked people and past connections are excluded.
4. No model is called, and the same data with and without the reflection viewed gives the same suggestions and Discover order (MN-018).
5. With no ratings, it explains how to start.

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 1. Counts, average rating, most common public tags.
- **Deferred**: Any use in matching; model-written reflections.

### 5. Traceability

- **PRD Anchors**: FR-031, MD-029, MN-018, AC-025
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
