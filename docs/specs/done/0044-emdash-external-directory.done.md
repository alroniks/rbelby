# Feature Spec: 0044 - External Clubs & Events in EmDash

## 1. Context & Specification (The "What")

- **Goal:** Manage temporary non-Brevly Belarusian ACP club and calendar records (`External Club`s and `External Event`s from [ADR-0005](../../adr/0005-external-directory-supplement-and-rpc-cache.md)) via EmDash CMS instead of static repo files (`rbelby/data/external-clubs.json`, `rbelby/data/external-events.json`), allowing editors to publish ride updates (`resultsUrl`, `announcementUrl`, `cancelled`/`postponed` status, `trackUrl`, `nameEn`, dates, start places) on the live site without local edits, commits, or redeploys while Journal ([0027](../0027-journal.md)) is still postponed.
- **Admin & SEO Isolation:** Keep `posts`, `pages`, `category`, `tag`, `media`, and `bylines` for future Journal (`0027`) and Learn support, while disabling the frontend toolbar (`toolbar: false`), branding admin settings (`Randonneurs Belarus`, `/rbel-icon.png`, `/favicon.svg`, `footerLabel: false`), passing `siteUrl`, setting clean defaults in `.emdash/seed.json` (`settings`), hiding unused WordPress-like nav entries (`calendar`, `comments`, `menus`, `redirects`, `widgets`, `sections`, `import`), overriding EmDash's injected `/sitemap.xml` and `/sitemap-[collection].xml`, and enforcing `X-Robots-Tag: noindex` across `/_emdash/*` and `/.well-known/oauth-*` so public `<head>` SEO stays owned exclusively by `Layout.astro`.
- **User Flow:**
  - _Editor:_ Edits or adds an External Event or External Club in `/_emdash/admin` (or syncs from the community Google Spreadsheet via `npm run sync:external`) and publishes -> `/`, `/calendar`, `/calendar.ics`, `/clubs`, and `/search` reflect the change live. When a club later joins Brevly, Brevly's `acpCode` automatically wins deduplication on `/clubs` ([ADR-0005](../../adr/0005-external-directory-supplement-and-rpc-cache.md)), and matching `(clubAcpCode, dateStart)` Brevly events automatically suppress duplicate external copies in `listDirectoryEvents()`.
  - _Visitor:_ Sees the identical unified national directory (no `"External"` badges, `ON BREVLY` pill only on Brevly-managed clubs, `_blank` + `arrow-up-right` on linked external rows/cards, warning `No announcement` chip until an announcement link exists, no stub detail pages).
- **Design:** No UI changes; reuses existing blocks in `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) from specs [0032](./0032-external-calendar-clubs-and-rpc-cache.done.md), [0037](./0037-clubs-directory-alignment.done.md), and [0038](./0038-calendar-actions-and-pagination.done.md).
- **Affected Areas:** `astro.config.mjs`, `src/live.config.ts`, `.emdash/seed.json`, `emdash-env.d.ts`, `src/lib/directory/` (`schemas.ts`, `types.ts`, `merger.ts`, `index.ts`, `directory.test.ts`), `src/components/calendar/CalendarPage.astro`, `src/components/club/ClubsDirectoryPage.astro`, `src/content.config.ts`, `scripts/sync-external-directory.mjs`, `scripts/sync-external-directory.test.mjs`, `docs/adr/0005-external-directory-supplement-and-rpc-cache.md`, `docs/adr/0007-emdash-cms-editorial-persistence.md`, `docs/CONSTITUTION.md`.

---

## 2. Technical Plan (The "How" for this specific feature)

### EmDash Collections (`routable: false`, `.emdash/seed.json`, `emdash-env.d.ts`)

- **`external_clubs` (`titleField: 'name'`, canonical `locale: 'ru'`):** `acp_code` (`^\d{6}$`, unique, indexed), `name` (required), `city`, `external_url`, `riders_count` (int), `season_km` (int), `sync_events` (boolean, default `true`, indexed). Pre-seeded with all 11 baseline Belarusian ACP clubs in `.emdash/seed.json`.
- **`external_events` (`titleField: 'name'`, canonical `locale: 'ru'`):** `club` (reference bound to `external_club_events` relation, `maxParentsPerChild: 1`), `club_acp_code` (optional select for non-club `cycling` events, required for `brevet`/`fleche`/`fest`, indexed for single-query list reads), `organizer` (external organizer name for non-club `cycling` events such as `ARF`), `name` (`name (RU)`, required), `name_en` (`name (EN)`, rendered on `/en/*` with fallback to `name`), `season_year` (int `2000..2100`, indexed), `type` (`brevet | fleche | fest | cycling`, indexed), `acp_sanctioned` (boolean, default `true`, indexed — `false` renders the `Non-ACP` badge for sub-200 km club brevets), `event_status` (`scheduled | cancelled | postponed`, indexed), `date_start` (`YYYY-MM-DD`, indexed), `date_end` (`YYYY-MM-DD`), `distances_km` (`multiSelect` of km values, normalized to sorted positive `number[]`), `start_place`, `elevation_m` (int), `announcement_url`, `results_url`, `track_url`.

### Async Directory Merger & Defensive Validation (`src/lib/directory/`)

- `listExternalDirectoryClubs()`, `listExternalDirectoryEvents()`, and `resolveExternalSources()` read published `locale: 'ru'` EmDash entries via `getEmDashCollection()` (paginated with cursors), awaited in `CalendarPage.astro`, `ClubsDirectoryPage.astro`, `listDirectoryClubs()`, and `listDirectoryEvents()`. When `CLOUDFLARE_ENV === 'dev'` (`ws-rbelby-dev`, where EmDash/D1 is omitted and stubbed in `astro.config.mjs`), external collections gracefully return `[]`.
- `DirectoryRuntimeConfig` (`externalClubs`, `externalEvents`) and `BREVLY_FIXTURES=1` (`SAMPLE_EXTERNAL_CLUBS`, `SAMPLE_EXTERNAL_EVENTS`) remain intact for deterministic `vitest` and local fixture mode.
- `parseEmDashExternalClubs()` and `parseEmDashExternalEvents()` normalize EmDash columns (`snake_case` fields, SQLite `0`/`1` booleans, `multiSelect` strings -> `number[]`, empty strings -> `undefined`) and validate each row with Zod, logging and skipping individual invalid/duplicate rows so editor typos never crash `/calendar` or `/clubs`.
- On Brevly (`listDirectoryClubs` and `listDirectoryEvents`), only ACP-coded clubs (`club.code` / `clubInfo.code`) and all of their events (including `< 200 km` non-ACP brevets) appear in the `rbel.by` directory and calendar.

### Google Sheet Sync CLI (`scripts/sync-external-directory.mjs`, `npm run sync:external`)

- Fetches the live community Google Spreadsheet CSV (or `--file <csv>`), parses ACP season dates (November/December -> `year + 1`), ride types (ACP club rides `<200 km` -> `type: 'brevet'` with `acp_sanctioned: false`, `200+ km` -> `type: 'brevet'` with `acp_sanctioned: true`, `Флеш` -> `fleche`, `Фест` -> `fest`), English titles (`name_en`), cancellations (`ОТМЕНЁН` -> `cancelled`), strips bare `poehali.net` / `rbel.by` announcement placeholders, routes `nakarte.me` links to `track_url`, respects `external_clubs.sync_events === false`, provisions missing schema/relation/fields automatically (`--ensure-schema`), and performs non-destructive upserts (`--dry-run`, `--overwrite`, `--export <dir>`).

---

## 3. Execution Tasks (The "Checklist")

- [x] Configure EmDash admin UI cleanup (`toolbar: false`, branding, `hiddenNavItems`), `src/live.config.ts`, `CLOUDFLARE_ENV=dev` build stubs in `astro.config.mjs`, `.emdash/seed.json` (`external_clubs`, `external_events`, `external_club_events`, 11 baseline clubs), and `emdash-env.d.ts`.
- [x] Build Google Sheet / CSV <-> EmDash sync & export CLI (`scripts/sync-external-directory.mjs`, `npm run sync:external`) with automatic schema provisioning and non-destructive upsert.
- [x] Refactor `src/lib/directory/` (`schemas.ts`, `types.ts`, `merger.ts`, `index.ts`) to async EmDash reads (`status: 'published', locale: 'ru'`), `nameEn` resolution on `'en'`, `(clubAcpCode, dateStart)` Brevly duplicate suppression, defensive per-row validation, and `CLOUDFLARE_ENV=dev` empty fallback while preserving `BREVLY_FIXTURES=1` and test overrides.
- [x] Update `CalendarPage.astro`, `ClubsDirectoryPage.astro`, `src/content.config.ts`, `src/lib/directory/directory.test.ts`, and `scripts/sync-external-directory.test.mjs`; remove `rbelby/data/external-*.json`; update [ADR-0005](../../adr/0005-external-directory-supplement-and-rpc-cache.md), [ADR-0007](../../adr/0007-emdash-cms-editorial-persistence.md), and [`docs/CONSTITUTION.md`](../../CONSTITUTION.md).
- [x] `npx emdash seed --validate`, `npm run format`, `npm run check`, `npm run tests`, `npm run build`, and `CLOUDFLARE_ENV=dev npm run build` pass.

---

## 4. Drafts & Notes (Living Document)

- `Depends on:` [0032](./0032-external-calendar-clubs-and-rpc-cache.done.md), [0043](./0043-emdash-cms-foundation.done.md).
- After deploying this change to production (`ws-rbelby`), run `npm run sync:external -- --url https://rbel.by` (after authenticating via `npx emdash login --url https://rbel.by` or passing `--token`) to create the `external_clubs` / `external_events` schema and seed initial data from the live Google Sheet into production D1 (`rd-store`).
