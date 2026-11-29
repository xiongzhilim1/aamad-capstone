# US-028 — Open a prep card before a meet-up

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 1; FR-030)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-028

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-028
- **Title**: Open a prep card before a meet-up
- **Priority**: Must
- **Persona**: Participant

### 2. Narrative

As a participant, I want a short card before I meet a connection, so that I arrive knowing where we left off.

### 3. Acceptance Criteria

1. Given a connection, when I open Prepare, then the card shows my last check-in, my notes and open items, what the connection page already shows me, and fixed questions; no model is called (MD-028).
2. The card works with AI switched off, over budget or unavailable.
3. With no notes and no check-in, the card still shows a useful default and an empty state, not an error.
4. It contains nothing that the connection page does not already show me, apart from my own notes, items and check-ins; nothing from the other person's check-ins or ratings.
5. Content from my notes is marked "From your note" (MN-021).

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 1. Code-built card for one connection; also the fallback for US-031.
- **Deferred**: Cards for several people or an event.

### 5. Traceability

- **PRD Anchors**: FR-030, MD-028, MN-021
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
