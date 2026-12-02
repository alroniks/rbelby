---
id: 0022-01
spec: 0022
title: Resolve event page design decisions and consolidate Event Row
status: draft
depends_on: []
scope:
  - src/components/common/*
  - src/components/calendar/*
  - src/components/club/*
  - src/components/home/*
  - src/components/event/*
---

# 0022-01: Resolve event page design decisions and consolidate Event Row

## Goal

Two operator/design decisions surfaced during Spec `0022` are settled, and the parallel `Event / Row` (`EeBRi`) implementations across Specs `0021`, `0023`, and `0024` are merged into one shared component.

## Read first

- `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `Event / Row` (`EeBRi`) and `Share Card` (`S9Inr`).
- `docs/specs/0022-event-page.md`, `docs/specs/0026-results-riders.md`, and `docs/specs/0031-live-api-runtime-deploy.md`.
- `src/components/event/Startlist.astro` and `src/components/event/ShareCard.astro` (after `0022` merges).
- `src/components/calendar/EventRow.astro`, `src/components/club/ClubEventRow.astro`, and Home's next-starts row in `src/components/home/` (after `0021`, `0023`, and `0024` merge).

## Do

1. **Startlist design block (operator decision required before `status: ready`)**: `design/rbelby.pen` has no `Block / Event / Startlist` node; `src/components/event/Startlist.astro` uses `Surface`/`Border`/`Pill` semantic tokens. Decide whether to design a dedicated `.pen` block first or keep the semantic-token layout, then align `Startlist.astro` if the design changes.
2. **Share Card `Story` and `Save image` actions (`S9Inr`, operator decision required before `status: ready`)**: Omitted in `0022` because no event share-image endpoint exists yet (unlike `0026` ride-result share images). Decide whether to build an event share-image endpoint later or remove those two buttons from `S9Inr` in `rbelby.pen`, and update `ShareCard.astro` only if an endpoint ships.
3. **Consolidate `Event / Row` (`EeBRi`)**: Merge `src/components/calendar/EventRow.astro`, `src/components/club/ClubEventRow.astro`, and Home's next-starts row into one shared Astro component (`src/components/common/EventRow.astro` or `src/components/event/EventRow.astro`) before Spec `0031` adds the `404` next-starts island and Spec `0026` adds results.

## Don't

- Never edit `design/rbelby.pen` from an agent; `.pen` updates happen upstream in Brevly's `design/brevly-rbelby.pen` and are refreshed by the operator.
- Don't add client-side frameworks or duplicate row markup across page folders once consolidated.

## Acceptance

- [ ] Operator decisions for `Startlist` design block and `Share Card` (`S9Inr`) image actions are recorded and reflected in `src/components/event/`.
- [ ] Calendar (`0021`), Club (`0023`), and Home (`0024`) event lists render via the single shared `Event / Row` (`EeBRi`) component, and duplicate row files are deleted.
- [ ] `npm run format`, `npm run check`, and `npm run build` pass.

## Notes

- Keep in `status: draft` until PRs #187–#190 are merged to `main` and the operator resolves items 1 and 2 above.
