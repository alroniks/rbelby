---
id: 0022-02
spec: 0022
title: Resolve event Rules, Startlist, and Share Card design decisions
status: draft
depends_on: []
scope:
  - src/components/event/*
  - rbelby/site/*/event-rules.json
---

# 0022-02: Resolve event Rules, Startlist, and Share Card design decisions

## Goal

Record and implement operator decisions for the three open design mismatches on Event pages (`0022`) against `design/rbelby.pen`.

## Read first

- `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `Screen: Event · Brevet` (`yQgVV`), `Block / Event / Rules` (`dtDLB`), and `Share Card` (`S9Inr`).
- `docs/specs/done/0022-event-page.done.md`
- `src/components/event/EventPage.astro`
- `src/components/event/Startlist.astro`
- `src/components/event/ShareCard.astro`

## Do

1. **`Block / Event / Rules` (`dtDLB`, `"RULES & REQUIREMENTS"`, operator decision required):** `Screen: Event · Brevet` (`yQgVV` `hiIBK`) renders 5 ride rules at the bottom of the main column (helmet, dusk-to-dawn lights, traffic laws, self-supported riding, control check-in windows), omitted in `0022`. Decide whether to add `EventRules.astro` backed by flat per-locale Site Config (`rbelby/site/{ru,be,en}/event-rules.json`, linking to `/learn/rules` once `0025` lands) or intentionally omit it.
2. **`Startlist` design block (operator decision required):** `design/rbelby.pen` has no `Block / Event / Startlist` node; `src/components/event/Startlist.astro` uses semantic tokens. Decide whether to add a dedicated node upstream in `brevly-rbelby.pen` first or keep the current semantic-token layout.
3. **`Share Card` `Story` and `Save image` actions (`S9Inr`, operator decision required):** Omitted in `0022` because no event share-image endpoint exists yet (unlike `0026` ride-result share images). Decide whether to build an event share-image generator later or remove those two buttons from `S9Inr` in `brevly-rbelby.pen`.

## Don't

- Never edit `design/rbelby.pen` from an agent; `.pen` changes happen upstream in Brevly's `design/brevly-rbelby.pen` and are refreshed by the operator.

## Acceptance

- [ ] Operator decisions for `Block / Event / Rules`, `Startlist`, and `Share Card` image actions are recorded and reflected in `src/components/event/`.
- [ ] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.

## Notes

- Keep in `status: draft` until the operator resolves items 1–3 above.
