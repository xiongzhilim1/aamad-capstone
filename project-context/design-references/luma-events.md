# Design reference: Luma event list and event page

A reference for a later Events iteration. It is **not approved scope**. Any change goes through `@ux.designer` `*design-ux` (a ux.md revision), then `@frontend.eng`. We borrow layout ideas, not Luma's brand, assets or copy.

Captured 2026-11-21 from public pages, Chromium, CSS pixels. Screenshots are in `luma/`:

| File | What it shows |
|------|---------------|
| `luma/01-discover-desktop.png` | `/discover` at 1280 px: compact event rows with square thumbnails, category tiles |
| `luma/02-event-detail-desktop.png` | An event page at 1280 px, full length |
| `luma/03-event-detail-mobile.png` | The same event page at 390 px, first screen |
| `luma/04-city-list-mobile.png` | City calendar at 390 px: photo hero, then the timeline starts |
| `luma/05-timeline-list-desktop.png` | City calendar at 1280 px: date-grouped timeline of event cards |

## 1. Why it reads as light

1. **One image per event does the visual work.** All other content is plain type on a near-white page. Each card has one square cover, and there are no icons inside cards except a tiny host avatar and a pin.
2. **Hierarchy comes from opacity, not from extra colours.** Titles use the ink colour at full opacity. Time, host and venue use the same ink at about 36% opacity. Only status pills ("Waiting list") use colour.
3. **Big radii, no borders, no shadows** on list cards. A white card at 80% opacity, with a 1 px white edge, sits on a #f8f8f8 page.
4. **Time is the organising axis.** The list is grouped by day ("Today · Saturday"), and a dotted vertical line links the day groups. The time ("17:00") sits above the title as a quiet line, so you can scan the day.
5. **The event page takes its tint from the cover.** The page background, section labels and secondary text are all shifted toward the cover's dominant hue. With a blue cover, for example, the page is #eaf2ff and the secondary text is rgba(23,68,141,.8). The page feels made for that event without anyone designing it.
6. **Two columns on the event page at desktop width.** On the left: the cover, the host and the tags. On the right: the title, the when and where, the registration card, then the long description. On phones it becomes one column in the order cover, title, when and where, then registration.

## 2. Observed tokens

| Element | Value |
|---------|-------|
| Font | `-apple-system, system-ui, Inter, Roboto, …`, the same system stack we use |
| Page background (list) | `#f8f8f8` |
| Ink | `rgb(21,21,21)` |
| Secondary text (list) | `rgba(21,21,21,.36)`, which **fails WCAG AA**: about 2.5:1 on white |
| List card | bg `rgba(255,255,255,.8)`, border `1px solid #fff`, radius **24px**, padding `12px 12px 12px 16px`, no shadow |
| List card cover | 120×120 px square, radius **16px**, on the right of the card |
| List card text | time 16/400 secondary, then the title **20/500** ink, then host and venue 16/400 secondary, each with a 16 px icon |
| Status pill | 12/500, blue `rgb(20,106,235)` on a pale blue fill |
| Day header | "Today" 16/500 ink, then the weekday 16/400 secondary, with a dot on the timeline rail |
| Event page H1 | **38px / 600**, tinted ink (`rgb(0,17,53)` on a blue cover) |
| Event page section label | 14/500, tinted secondary, with a hairline rule below ("About Event", "Location", "Hosted By") |
| Date block | a small calendar tile (month 8px caps over the day number) next to "Thursday 3 December" 16/500 and the time range 14/400 secondary |
| Venue block | the same tile size with a pin icon, then the venue 16/500 and the city 14/400 secondary |
| Registration card | bg `rgba(255,255,255,.32)`, border `1px rgba(255,255,255,.16)`, radius **24px**, shadow `0 1px 4px rgba(0,0,0,.1)`, a tinted header strip "Registration" |
| Primary button | full width in the card, radius **16px**, padding `10px 14px`, 16/500, solid accent fill |
| Content column | about 960 px container; left column about 330 px; right column 566 px |

## 3. What maps onto our Events screens

Our current state: `EventCard` in `frontend/components/cards.tsx` is a text card (radius 10, 1 px border), and `/events/[id]` uses the stage tabs *Details* · *Going* · *After the event* (ux.md §3 J04). Palette A tokens are in `frontend/app/tokens.css`.

**Borrow (low cost, fits ux.md):**
- A date-grouped list with a quiet time line above the title and host and venue as secondary lines. Our data already has the date, time, venue and organiser.
- A calendar tile for the date and a pin tile for the venue, both at the top of the event page.
- A boxed registration card. It holds *Register*, our state chips (You registered, Waiting for the host, Attendance confirmed) and *I was there*. This gives each event's main action one clear home.
- Section labels with a hairline rule, in place of heavier headings.
- Larger radii (cards about 16–20 px, the cover about 12–16 px) and no card border on the paper background.

**Adapt, don't copy:**
- **Secondary text contrast.** Keep our `--color-muted` (#5c6270, which passes AA). Do not use 36% opacity. Our accessibility baseline (ux.md, NFR) outranks the look.
- **Cover tint.** Use a fixed tint per event category, or one derived from our Palette A, rather than sampling colours from an uploaded image. Sampling needs uploads and contrast checks we don't have.
- **Two columns** only from 1024 px (our `lg`). On phones, keep our stage tabs below the header block.

**Blocked by the data model:**
- **Event cover images do not exist.** No cover field is in the API contract or the database (`backend.md`), and synthetic data has no images. Options: (a) a generated cover, meaning a category colour field plus the date tile or initials, with no new field; (b) add `cover_url` to events, plus storage. Option (b) is a PRD, SAD and API change.

## 4. Suggested increment (for `@ux.designer` to shape)

1. The events list as a date-grouped timeline, with cards that have a cover on the right (a generated cover until real images exist).
2. An event page header block: the cover, the H1, the date tile and the venue tile, then the registration card. Stage tabs stay below it.
3. Token additions: `--radius-card-lg` (about 20 px) and `--radius-cover` (about 14 px). No new colours unless category tints are approved.
4. Re-baseline the affected visual snapshots through `*update-visual-baselines` after operator review.

## Sources

- https://luma.com/discover, https://luma.com/singapore and one public event page (`luma.com/tivp43yk`), viewed 2026-11-21 via Playwright. Values come from `getComputedStyle` on rendered elements.
- `project-context/1.define/ux.md` §3–§4, `frontend/app/tokens.css`, `frontend/components/cards.tsx`, `project-context/2.build/backend.md`.

## Assumptions

- Luma's styles change often, so the values are a snapshot from the capture date, not a spec.
- The cover-derived tint is an inference from one event (blue cover, blue page). It was not checked across many events.
- The screenshots are kept only as an internal design reference and are not shipped in the app.

## Open Questions

- **OQ-DR01** Generated covers (no data change) or real `cover_url` uploads (PRD, SAD and API change)?
- **OQ-DR02** Should the Events tab switch to the timeline list in place of the current card list, or offer both?
- **OQ-DR03** Approve category tints as new tokens, or stay within Palette A?

## Audit

- 2026-11-21. Operator-requested design research, done in the main session outside a persona epic. Read-only browsing of public pages; no application code changed. Model: claude-opus-5-5.
