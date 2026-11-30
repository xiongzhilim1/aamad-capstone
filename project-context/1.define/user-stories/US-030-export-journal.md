# US-030 — Export my journal

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 1; FR-032)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-030

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-030
- **Title**: Export my journal
- **Priority**: Should
- **Persona**: Participant

### 2. Narrative

As a participant, I want to download my own journal, so that I keep it outside the app.

### 3. Acceptance Criteria

1. Given I choose Export, then a warning that the file holds notes about other people appears before the download (AC-028).
2. Markdown and JSON files hold only my notes, open items and check-ins, plus display names and dates (MD-030).
3. The files contain no contact details, matching-only fields, other people's check-ins or ratings, or currently blocked people.
4. Past connections' notes that I still keep are included.
5. The log stores my id and the time, and no content.
6. Nobody can export another person's journal (forged actor included).

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 1. Markdown and JSON.
- **Deferred**: Contact details; scheduled or emailed exports.

### 5. Traceability

- **PRD Anchors**: FR-032, MD-030, NFR-008, AC-028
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
