---
id: 0022-01
spec: 0022
title: Consolidate shared Event Row and Fest Tile and align Event canvas
status: ready
depends_on: []
scope:
  - src/components/common/*
  - src/components/calendar/*
  - src/components/club/*
  - src/components/home/*
  - src/components/event/EventPage.astro
---

# 0022-01: Consolidate shared Event Row and Fest Tile and align Event canvas

## Goal

Merge the duplicate `Event / Row` (`EeBRi`) and `Event / Fest Tile` (`E4CPth`) implementations across Calendar (`0021`), Club (`0023`), Home (`0024`), and `404` (`0031`) into single shared components under `src/components/common/`, and align `EventPage.astro` canvas surface with `design/rbelby.pen`.

## Read first

- `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `Event / Row` (`EeBRi`), `Event / Fest Tile` (`E4CPth`), and `Screen: Event · Brevet` (`yQgVV`).
- `src/components/calendar/EventRow.astro`
- `src/components/club/ClubEventRow.astro`
- `src/components/home/EventRow.astro`
- `src/components/common/NotFoundNextStarts.astro`
- `src/components/calendar/FestTile.astro`
- `src/components/home/FestTile.astro`
- `src/components/event/EventPage.astro`

## Do

1. **Consolidate `Event / Row` (`EeBRi`):** Merge `src/components/calendar/EventRow.astro`, `src/components/club/ClubEventRow.astro`, and `src/components/home/EventRow.astro` into one shared `src/components/common/EventRow.astro` consumed by Calendar (`CalendarSchedule`), Club (`ClubDetailView`), Home (`NextStarts`), and `404` (`NotFoundNextStarts`), preserving context-specific metadata options (club/start/type/elevation) and deleting the 3 duplicate row files.
2. **Consolidate `Event / Fest Tile` (`E4CPth`):** Merge `src/components/calendar/FestTile.astro` and `src/components/home/FestTile.astro` into one shared `src/components/common/FestTile.astro` consumed by Calendar (`CalendarSchedule`) and Home (`NextStarts`), deleting the 2 duplicate files.
3. **Align Event canvas (`yQgVV` `TJMzL`):** Switch `<main>` in `src/components/event/EventPage.astro` (both `ok` and `unavailable` states) from `bg-surface-page` to `bg-surface`.

## Don't

- Don't change Startlist, `ShareCard`, or add `Event / Rules` (`dtDLB`) in this ticket — those operator decisions are tracked separately in `0022-02`.
- Don't add client-side frameworks or duplicate row/tile formatting logic.

## Acceptance

- [ ] Calendar (`0021`), Club (`0023`), Home (`0024`), and `404` (`0031`) render via the single shared `src/components/common/EventRow.astro` and `src/components/common/FestTile.astro`, and the 5 duplicate files are deleted.
- [ ] `EventPage.astro` uses `bg-surface` matching `design/rbelby.pen`.
- [ ] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.

## Notes

- Operator design decisions previously in this ticket were split into `0022-02` so component deduplication and canvas alignment can ship immediately.
