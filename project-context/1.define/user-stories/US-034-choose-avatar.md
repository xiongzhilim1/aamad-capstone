# US-034 — Choose an avatar

## Context & Instructions
User story produced by `@product-mgr` `*create-stories` from the PRD and system description. Scope is limited to the PRD; nothing is invented here.

## Input Requirements

**PRD Document**: `project-context/1.define/prd.md` §4 (v1.3, slice 3; FR-035)
**System Description** (optional): `project-context/1.define/system-description.md`
**Story ID**: US-034

## User Story Structure — Generate All Sections Below

### 1. Story Identity

- **ID**: US-034
- **Title**: Choose an avatar
- **Priority**: Should
- **Persona**: Participant

### 2. Narrative

As a participant, I want to choose an illustrated avatar, so that my profile feels personal without a photo.

### 3. Acceptance Criteria

1. I can pick any of the supplied avatars or keep initials, which is the default (MD-033).
2. The picker says that the avatars are AI-generated illustrations; alt text is neutral.
3. There is no photo upload endpoint.
4. No avatar is assigned from a name, stage, faith or any other field, and none reaches a model or matching (MN-025).
5. The picker works by keyboard and screen reader.

### 4. Scope Notes

- **In Scope for MVP**: Increment v1.3, slice 3. The 15 supplied avatars plus initials; several people may have the same one.
- **Deferred**: Uploaded photos; more avatars.

### 5. Traceability

- **PRD Anchors**: FR-035, MD-033, MN-025, MP-011
- **Related SFS**: to be created by `@system.arch` (`project-context/1.define/sfs/`)

## Sources

- `project-context/1.define/prd.md` (v1.3)
- `project-context/1.define/system-description.md`

## Assumptions

- Synthetic data only; no real users (MN-008).
- Defaults are those accepted by the operator on 2026-11-29 (prd.md Assumptions).

## Open Questions

- Operator to confirm that the Higgsfield terms allow public web use (prd.md OQ-13).

## Audit

- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` — runtime resolved: `crewai`
- 2026-11-29 — persona: `product-mgr` — action: `*create-stories` (update) — 15 avatars, repeats allowed (operator).
