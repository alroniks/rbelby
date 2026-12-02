---
id: 0023-01
spec: 0023
title: Align Clubs directory layout, Club Card initials, and canvases with design
status: ready
depends_on: []
scope:
  - src/components/club/**
---

# 0023-01: Align Clubs directory layout, Club Card initials, and canvases with design

## Goal

Align `/clubs` (`Pm4EK`), `Block / Club / Card` (`hvgxD`), and `/clubs/[id]` (`i9VnI`) canvases and section order with `design/rbelby.pen`.

## Read first

- `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `Clubs` (`Pm4EK`), `Block / Club / Card` (`hvgxD`), `Block / Clubs / Why Join` (`YcZMy`), `Block / Clubs / In Numbers` (`avo44`), and `Screen: Club` (`i9VnI`).
- `docs/specs/done/0023-clubs.done.md`
- `src/components/club/ClubsDirectoryPage.astro`
- `src/components/club/ClubsDirectoryIsland.astro`
- `src/components/club/ClubCard.astro`
- `src/components/club/ClubsInNumbers.astro`
- `src/components/club/ClubDetailView.astro`
- `src/components/home/ClubTile.astro` (for initials helper pattern)

## Do

1. **Fix `/clubs` section order (`Pm4EK` `fz5K6`):** Move `<ClubsInNumbers />` out of the top club-cards section and render it **below** `<ClubsWhyJoin />` inside the bottom `bg-surface` `Numbers & CTA` section (`pt-16 pb-20 lg:pt-20 lg:pb-24`, `gap-8`) directly above `<CtaBand />`. Stream the full directory body cleanly inside a single `listClubs` island (or pass `whyJoin` content into `ClubsDirectoryIsland.astro` so `ClubsWhyJoin` still sits cleanly between the cards band and `Numbers & CTA` without duplicate RPC calls).
2. **`ClubCard` initials circle (`hvgxD` `G9MAor` / `Vm6CD`):** In `src/components/club/ClubCard.astro`, when `logoUrl` is absent, render the `56×56` (`size-14`) circular `bg-surface border-border-strong rounded-full border` badge showing the club's 2-letter uppercase initials (`font-heading text-brand-ink text-[18px] font-black`), reusing the shared initials helper logic rather than duplicating it.
3. **Align canvas tokens (`Pm4EK`, `i9VnI`):** Switch the bottom CTA wrapper in `ClubsDirectoryPage.astro` and `<main>` in `ClubDetailView.astro` (both normal and `unavailable` states) from `bg-surface-page` to `bg-surface`.

## Don't

- Don't synthesize API-gated metrics belonging to `0031-01` (search, city filter, member counts, season km bar chart, `RIDERS`/`CITIES` header stats, or `Club Stats` bar fields absent from `brevly.public.v1`).
- Don't touch `design/rbelby.pen`.

## Acceptance

- [ ] `/clubs` renders Club Cards → `Why Join` (dark ink band) → `In Numbers` + `CTA Band` (`bg-surface`), matching `Pm4EK`.
- [ ] `ClubCard` shows the 56×56 initials circle whenever `logoUrl` is not provided.
- [ ] `/clubs` and `/clubs/[id]` use `bg-surface` canvases matching `design/rbelby.pen`.
- [ ] `npm run format`, `npm run check`, and `npm run build` pass.

## Notes

- Check whether `PageHeader` right-hand stats derivable from `GetRegion`/`ListClubs` belong here or in `0031-01`; `RIDERS` and `CITIES` wait on `0031-01` (`Brevly 0095`).
