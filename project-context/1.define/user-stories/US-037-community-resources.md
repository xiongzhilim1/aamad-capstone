# US-037 — Suggest and browse resources

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 5; FR-038)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-037

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-037
- **Title**: Suggest and browse resources
- **Priority**: Should
- **Persona**: Participant and Admin

### 2. Narrative

As a participant, I want to suggest and browse useful resources, so that the community can learn from each other.

### 3. Acceptance Criteria

1. Given I submit a title, type, summary and audience, then the resource waits for the admin and I see its status.
2. Before approval, any other participant gets not-found in lists, details and the API; after approval it appears, and the decision is logged (AC-040).
3. A non-admin cannot approve or reject (AC-040); the admin may approve their own, logged.
4. Audience is one or more of the three stages and *changing career*; profile stages do not change.
5. I can filter by audience, type and Editor's pick, and search; empty results have a clear next step.
6. The seed has 30 to 40 entries labelled synthetic, with no outside links; no model is called (MN-023).

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 5. Submit, approve, reject, browse, filter.
- **Deferred**: Editor role; links; comments, likes, counts.

### 5. Traceability

- **PRD Anchors**: FR-038, MD-036, MN-023, MP-012, AC-040
- **Related SFS**: to be created by `@system.arch` (`project-context/1.define/sfs/`)

## Sources

- `project-context/1.define/prd.md` (v1.3)
- `project-context/1.define/system-description.md`

## Assumptions

- Synthetic data only; no real users (MN-008).
- Defaults are those accepted by the operator on 2026-11-29 (prd.md Assumptions).

## Open Questions

- OQ-19: types, lengths, who writes the entries.

## Audit

- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` — runtime resolved: `crewai`
- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` (operator change) — slice number follows the new v1.3 build order (prd.md §4).
