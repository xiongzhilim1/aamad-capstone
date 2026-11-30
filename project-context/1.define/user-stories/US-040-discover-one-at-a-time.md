# US-040 — Discover one at a time

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 2; FR-041)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-040

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-040
- **Title**: Discover one at a time
- **Priority**: Should
- **Persona**: Participant

### 2. Narrative

As a participant, I want to look at one person, circle or event at a time, so that I can give each a fair look.

### 3. Acceptance Criteria

1. One at a time is one tap from the list and back, and keeps the filters.
2. Cards keep the list's neutral order under the current filters; pressing Suggest moves AI-suggested people and circles first, labelled, with their reasons.
3. Rows for People, Circles and Events each have an explanation that works by keyboard and touch.
4. The Events row lists only approved upcoming events by date, and Suggest does not reorder it (AC-042).
5. "Not now" sends no request and stores nothing; the next visit shows the card again (AC-042).
6. The end of the cards, no results, loading and errors each have a clear next step; if AI is unavailable, browsing still works (MC-005).
7. AC-001 and AC-005 hold for every card.

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 2. Cards, three rows, Previous, Not now, Next.
- **Deferred**: AI-ranked events; the "What do you need right now?" chooser.

### 5. Traceability

- **PRD Anchors**: FR-041, MD-039, MN-024, MP-012, AC-042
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
