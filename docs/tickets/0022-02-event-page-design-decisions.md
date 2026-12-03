---
id: 0022-02
spec: 0022
title: Resolve event Rules, Startlist, and Share Card design decisions
status: ready
depends_on: []
scope:
  - src/components/event/**
  - src/content.config.ts
  - rbelby/site/*/event-rules.json
  - src/i18n/locales/*.json
---

# 0022-02: Resolve event Rules, Startlist, and Share Card design decisions

## Goal

Implement the resolved Event page decisions across code and site configuration to match `design/rbelby.pen`: add `EventRules.astro` backed by per-locale JSON, keep `Startlist.astro` aligned with the new `Block / Event / Startlist` canvas component, and show the 2×2 demo button grid on `ShareCard.astro`.

## Read first

- `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `Screen: Event · Brevet` (`yQgVV`), `Block / Event / Rules` (`dtDLB`), `Block / Event / Startlist` (`wfgGw`), and `Block / Event / Share Card` (`S9Inr`).
- `docs/specs/done/0022-event-page.done.md`
- `src/components/event/EventPage.astro`
- `src/components/event/ShareCard.astro`
- `src/content.config.ts`

## Do

1. **`EventRules.astro` (`dtDLB`, `"RULES & REQUIREMENTS"`):**
   - Add `eventRules` Zod schema and flat per-locale loader `getSiteEventRules(locale)` in `src/content.config.ts` backed by `rbelby/site/{ru,be,en}/event-rules.json`.
   - Write 5 concise ACP safety and homologation bullets valid across Brevets, Flèches, and Fests in `rbelby/site/{ru,be,en}/event-rules.json` (mandatory helmet, dusk-to-dawn lights & reflective gear, open-road traffic laws, self-supported riding between controls, control proof within official time limits) plus localized `"Full rules →"` link label (`learn/rules`).
   - Build `src/components/event/EventRules.astro` matching `dtDLB` and render it in `EventPage.astro` right after `RouteNavigation` and above `Startlist` whenever `event.status !== 'cancelled'`.
2. **`Startlist.astro` (`wfgGw`):**
   - Preserve the existing date-grouped pill layout (`Startlist.astro`), which now matches `Block / Event / Startlist` (`wfgGw`) in `design/rbelby.pen`.
3. **`ShareCard.astro` (`S9Inr`):**
   - Update the action area to a 2×2 grid matching `S9Inr`: Row 1 keeps active `Telegram` + `Copy link`; Row 2 renders disabled demo buttons `Story` (`Instagram` icon) + `Save image` (`Download` icon) with `disabled`, `opacity-45 cursor-not-allowed`, and `title={t('common.soon')}`, followed by the muted caption `Story & poster download — coming soon` (`ru`/`be`/`en` in `src/i18n/locales/*.json`).
   - Full `<canvas>` poster export is deferred to `0022-03`.

## Don't

- Never edit `design/rbelby.pen` in this implementation ticket (design updates landed separately).
- Do not modify `src/lib/brevly/`.

## Acceptance

- [ ] `EventRules.astro` renders on non-cancelled `brevet`, `fleche`, and `fest` pages in `ru`/`be`/`en` above `Startlist` and links to `/learn/rules`.
- [ ] `ShareCard.astro` shows active `Telegram` + `Copy link` on Row 1 and disabled `Story` + `Save image` with the coming-soon caption on Row 2.
- [ ] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.
