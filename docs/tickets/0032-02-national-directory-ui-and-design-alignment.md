---
id: 0032-02
spec: 0032
title: Wire merged national directory and updated design layouts across pages
status: draft
depends_on: [0032-01]
scope:
  - src/components/**
  - src/i18n/locales/**
  - src/pages/**
  - docs/specs/**
---

# 0032-02: Wire merged national directory and updated design layouts across pages

## Goal

Update shared components (`EventRow`, `FestTile`, `ClubCard`, `ClubTile`, `ClubHeader`, `YearOverview`, `Navbar`) to match the revised `design/rbelby.pen` layouts, wire `/`, `/calendar`, `/clubs`, and `404` to `src/lib/directory/`, and archive Spec `0032`.

## Read first

- `design/rbelby.pen` (`wi0Q2`, `EeBRi`, `FdELV`, `hvgxD`, `mDtAc`, `zRlmZ`, `yy7MA`, `DcNuR`, `hnnzt`, `SldPJ`, `yqjPc` / `ocjTT`, `AH4z2` / `VKWxg`, `Pm4EK` / `oWJYE`, `xZTq6` / `tzrtd`, `SYCB9`)
- `docs/specs/0032-external-calendar-clubs-and-rpc-cache.md`
- `src/lib/directory/` (added in `0032-01`)

## Do

1. Add `ru`/`be`/`en` i18n strings (`ON BREVLY`, `ACP` prefix, `Results` sublabel) in `src/i18n/locales/*.json`; keep `StatusChip.astro` states unchanged (no `EXTERNAL` badge).
2. Update `EventRow.astro` (`EeBRi` horizontal fixed-width right slots, `ChevronRight` / `ArrowUpRight` / empty `18×18` slot), `FestTile.astro` (`hnnzt`), `YearOverview.astro` (`#event-ext-{slug}` scroll anchors), `ClubCard.astro` (`hvgxD` top `Platform Row`, `ON BREVLY` only on Brevly clubs, `48×48` optically centered logo, 2-line club name), `ClubTile.astro` (`zRlmZ`), `ClubHeader.astro` (`DcNuR` `112×112` initials circle fallback), and `Navbar.astro` (`SldPJ` `36px` Sign In height).
3. Wire `CalendarSchedule.astro` (`YearOverview` above `CalendarFinder`, single-fetch in-memory filtering, degraded `DataNotice` above external rides, JSON-LD `ItemList` omitting unlinked external rows), `ClubsDirectoryIsland.astro`, `ClubsInNumbers.astro`, `NextStarts.astro`, `ClubsSection.astro`, `SeasonStats.astro`, and `NotFoundNextStarts.astro` to `src/lib/directory/`.
4. Delete `docs/tickets/0032-02-national-directory-ui-and-design-alignment.md`, mark Spec `0032` tasks `[x]` and `git mv` it to `docs/specs/done/0032-external-calendar-clubs-and-rpc-cache.done.md`, update `docs/specs/README.md` (`Done`), and run `node scripts/tickets.mjs progress --write`.

## Don't

- Do not add `EXTERNAL` badges or create `/clubs/[id]` or `/events/[id]` routes for external items.
- Do not modify `design/rbelby.pen`.

## Acceptance

- [ ] All UI blocks match `design/rbelby.pen` in light and dark mode using semantic tokens only.
- [ ] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass, and live local verification (`BREVLY_FIXTURES=1` + `wrangler dev`) succeeds.
