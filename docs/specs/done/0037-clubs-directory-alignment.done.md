# Feature Spec: 0037 - Clubs Directory Design Alignment

## 1. Context & Specification (The "What")

- **Goal:** Bring `/clubs`, `/be/clubs`, and `/en/clubs` into visual and functional alignment with `design/rbelby.pen` screen `Pm4EK` (`rbel.by Screen: Clubs`), closing the gaps between the live implementation and the design.
- **User Flow:** A visitor opens `/clubs`, sees summary figures (`RIDERS`, `EVENTS`, `CITIES`) in the page header, searches by club name/city/ACP code, filters by city chip or sorts by `ACP code`, `Name A–Z`, `Events`, or `Next start`, reviews each club's 3-column metrics (`Events`, `Riders`, `KM in {year}`), and explores the season kilometres chart and milestone tiles at the bottom of the page.
- **Design:** `design/rbelby.pen` frame `rbel.by · Public Site` (`iexz1`):
  - `Pm4EK` (`rbel.by Screen: Clubs`)
  - `c4mOR` (`TNL1O` `Block / Common / Page Header` with `Actions` stats)
  - `d9iq9h` (`Toolbar` — search pill, city filter chips with counts, sort dropdown)
  - `hvgxD` (`Block / Club / Card`) & `mDtAc` (`Item · Club card · platform states`)
  - `avo44` (`Block / Clubs / In Numbers` — club kilometres horizontal bars + 3 milestone tiles)
- **Affected Areas:** `docs/specs/`, `docs/tickets/`, `src/lib/directory/`, `rbelby/site/`, `src/content.config.ts`, `src/i18n/locales/`, `src/components/club/`, `src/components/search/`, `src/pages/**/clubs/index.astro`, `astro.config.mjs`, and `src/pages/dev/blocks.astro`.

## 2. Technical Plan (The "How" for this specific feature)

- **Data:**
  - Extend `externalClubSchema` and directory club types with optional `ridersCount` and `seasonKm`; backfill `city` onto `BrevlyDirectoryClub` by matching `acpCode` against external club entries while leaving `ridersCount`/`seasonKm` undefined on Brevly clubs until `brevly.public.v1` exposes them.
  - Store curated season kilometres bars, milestone tiles, fallback cities count, and regional riders count in `rbelby/site/{ru,be,en}/clubs-in-numbers.json`, validated by `siteClubsInNumbersSchema` in `src/content.config.ts` (per ADR-0004 and ADR-0006).
  - Hybrid `PageHeader` stats: compute `events` and `cities` live from the merged directory (falling back to `citiesCountFallback` only when no club has a city) and read `riders` from `clubs-in-numbers.json`.
- **Rendering:**
  - Switch `/clubs`, `/be/clubs`, and `/en/clubs` index pages to `prerender = false` and add them to `astro.config.mjs` sitemap `customPages` so URL query params (`?q=`, `?city=`, `?sort=`) are resolved server-side inside `ClubsDirectoryIsland` and enhanced with instant client-side Vanilla JS filtering/sorting (plus `MutationObserver` for `server:defer` hydration).
- **UI/UX changes:**
  - `ClubCard.astro`: render the 3-column stats grid (`Events`, `Riders`, `KM in {year}`), showing a muted `Soon` pill in `Riders` and `KM in {year}` cells when missing on Brevly clubs.
  - `ClubsInNumbers.astro`: render the `avo44` 2-column layout (proportional club kilometres bars card + 3 milestone tiles).
  - `ClubsDirectoryIsland.astro`: render `PageHeader` summary stats in `slot="actions"`, the `d9iq9h` toolbar above the club grid, and localized city chips.

## 3. Execution Tasks (The "Checklist")

### Phase 1: Specs, Schemas, Merger & Content Config

- [x] Document Spec `0037`, update `docs/specs/README.md`, and update `docs/tickets/0031-01-brevly-api-gap-blocks.md`.
- [x] Extend `src/lib/directory/` schemas, types, merger (`city` ACP backfill + external stats propagation), sample fixtures, and `/search` city handling.
- [x] Add `rbelby/site/{ru,be,en}/clubs-in-numbers.json`, `siteClubsInNumbers` in `src/content.config.ts`, and localized UI strings in `src/i18n/locales/{ru,be,en}.json`.

### Phase 2: UI Components, Routing & Tests

- [x] Extend `src/components/club/format.ts` with compact km formatting, trilingual city normalization/localization, filter parsing, and club sorting helpers.
- [x] Update `ClubCard.astro`, `ClubsInNumbers.astro`, `ClubsDirectoryPage.astro`, `ClubsDirectoryIsland.astro`, `/clubs` routes, `astro.config.mjs`, and `/dev/blocks`.
- [x] Add unit tests in `src/lib/directory/directory.test.ts` and `src/components/club/format.test.ts` and verify `npm run format`, `npm run check`, `npm run tests`, `npm run build`, and Playwright browser checks.

## 4. Drafts & Notes (Living Document)

- Sort options intentionally exclude ranking clubs by `ridersCount` or `seasonKm`, keeping `ACP code`, `Name A–Z`, `Events`, and `Next start` per design notes and Constitution rules.
