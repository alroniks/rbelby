# Feature Spec: 0032 - External national calendar, clubs & Worker RPC cache

## 1. Context & Specification (The "What")

- **Goal:** Let `rbel.by` display the complete Belarusian ACP brevet calendar and national club directory (including clubs not yet using Brevly) without adding unmanaged clubs to Brevly, without creating empty stub detail pages on `rbel.by`, and without redundant cross-zone RPC calls on every page/filter load ([ADR-0005](../adr/0005-external-directory-supplement-and-rpc-cache.md)).
- **User Flow:**
  - _Visitor on `/`, `/calendar`, `/clubs`, and `404`:_ Sees all Belarusian ACP clubs sorted strictly by ascending ACP number `ACP 520xxx`; **only Brevly-managed clubs** show an `ON BREVLY` pill, while non-Brevly clubs and all non-Brevly events carry **no `EXTERNAL` badge** so riders see one unified national calendar. Linked non-Brevly clubs and events (`externalUrl`, `announcementUrl`, or `resultsUrl`) open in a new tab (`ArrowUpRight`), while unlinked ones render cleanly as static cards/rows.
  - _Visitor when Brevly is unreachable:_ Sees cached Brevly responses (up to 24h `stale-if-error` on lists, 1h on details) seamlessly; on a cold miss, sees inline `DataNotice` at the top with `YearOverview` / external clubs and events rendered cleanly below.
  - _Operator:_ Maintains non-Brevly Belarusian clubs and events in two flat unlocalized JSON files (`rbelby/data/external-clubs.json` and `rbelby/data/external-events.json`). When a club later joins Brevly, Brevly deduplicates by `acpCode` automatically.
- **Design:** `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`):
  - `wi0Q2` (`Item · Event card · states` — includes `jDFhr` `State · FINISHED`; no `State · EXTERNAL`)
  - `EeBRi` (`Block / Event / Row` — horizontal fixed-width right slots) & `FdELV` (`Item · Event row · external states`)
  - `hvgxD` (`Block / Club / Card` — top `Platform Row`, `48×48` optically centered logo, 2-line title) & `mDtAc` (`Item · Club card · platform states`)
  - `zRlmZ` (`Block / Club / Tile` — vertical layout with top `Platform Row`, `48×48` logo, 2-line title) & `yy7MA` (`Item · Club tile · platform states`)
  - `DcNuR` (`Block / Club / Header` — `112×112` initials circle fallback optically centered)
  - `hnnzt` (`Item · Fest tile · external state` using `E4CPth` without status chip)
  - `SldPJ` (`Block / Common / Nav · Guest` — `36px` `Sign In` button height matching logo and theme toggle)
  - `yqjPc` / `ocjTT` (`rbel.by Screen: Calendar`) & `AH4z2` / `VKWxg` (`Calendar · live data unavailable`) — section order `Flagship Slider` → `Year Overview` → `Finder` → `Results`
  - `Pm4EK` / `oWJYE` (`rbel.by Screen: Clubs`), `xZTq6` / `tzrtd` (`rbel.by Screen: Home`)
  - `SYCB9` (`13 · Full national calendar & clubs` in `jQluo` `Decisions`)
- **Affected Areas:** `src/lib/brevly/`, `src/lib/directory/` (new), `src/content.config.ts`, `rbelby/data/`, `src/components/Navbar.astro`, `src/components/common/`, `src/components/calendar/`, `src/components/club/`, `src/components/home/`, `src/components/errors/`, `src/pages/**/calendar.astro`, `src/i18n/locales/`.

## 2. Technical Plan (The "How" for this specific feature)

### Data Contracts (`rbelby/data/` + `src/content.config.ts`)

Plain unlocalized data strings (no per-locale translations on external records per operator decision):

- `rbelby/data/external-clubs.json` (array, starts as `[]` on `main`):
  - `acpCode`: string matching `/^\d{6}$/` (e.g. `"520002"`) — unique primary key.
  - `name`: non-empty string.
  - `city`: optional string.
  - `externalUrl`: optional `https://` / `http://` URL (club thread, Telegram channel, or site).
- `rbelby/data/external-events.json` (array, starts as `[]` on `main`):
  - `slug`: unique kebab/alphanumeric ID (`^[a-z0-9-]+$`) used for in-page `#event-ext-{slug}` anchors on `/calendar`.
  - `seasonYear`: integer year (`2026..2100`).
  - `clubAcpCode`: string matching `/^\d{6}$/` referencing either an external club or a migrated Brevly club.
  - `name`: non-empty string.
  - `type`: `'brevet' | 'fleche' | 'fest'`.
  - `dateStart`: ISO date `YYYY-MM-DD`.
  - `dateEnd`: optional ISO date `YYYY-MM-DD` (defaults to `dateStart`).
  - `distancesKm`: non-empty array of positive numbers (e.g. `[200]` or `[200, 300]`).
  - `startPlace`: optional string.
  - `elevationM`: optional non-negative integer.
  - `status`: optional `'scheduled' | 'cancelled' | 'postponed'` (defaults to `'scheduled'`).
  - `announcementUrl`: optional `http(s)://` URL.
  - `resultsUrl`: optional `http(s)://` URL.
- Sample fixture mode (`BREVLY_FIXTURES=1`) + unit tests provide realistic sample external clubs (`520002`–`520006`) and sample external events without polluting production `rbelby/data/*.json`.

### Cloudflare Workers RPC Cache (`src/lib/brevly/`)

- Cache `200 OK` GET RPC payloads inside `src/lib/brevly/client.ts` using Cloudflare Workers' Cache API (`caches.open('brevly-rpc-v1')` with synthetic cache key `https://brevly-rpc-cache.rbel.by/<api-origin>/<method>?<canonical-params>`). Accept an optional `cache?: CacheStorage` override on `BrevlyRuntimeConfig` for deterministic Vitest tests; bypass cache when running in-memory fixtures (`BREVLY_FIXTURES=1`).
- TTL policy stored via `x-brevly-cached-at` response header metadata:
  - **List / region RPCs** (`getRegion`, `listEvents`, `listClubs`): **15 minutes** fresh (`900s`), **24 hours** stale-if-error (`86400s`).
  - **Detail / startlist / result RPCs** (`getEvent`, `getClub`, `listEventStartlist`, `listEventResults`, `getRideResult`, `getRegionalRider`, `getRegionShowcase`): **2 minutes** fresh (`120s`), **1 hour** stale-if-error (`3600s`).
- Never cache `not_found`, `unavailable`, or non-2xx upstream errors; never cache rendered HTML server islands so repo updates to `external-*.json` deploy instantaneously.

### Directory Merger & Business Rules (`src/lib/directory/`)

- **Brevly `acpCode` hydration:** Until Brevly adds `code` to `PublicClubSummary` on `ListClubs` (logged under Brevly spec `0095`), hydrate `code` on Brevly clubs via cached `getClub({ id, locale })` calls in parallel.
- **Club ordering & deduplication:** Derive each external club's `eventsCount` and `nextStartDate` automatically from `external-events.json`. Merge `[Brevly clubs + external clubs]`, deduplicate by `acpCode` with **Brevly winning automatically**, and sort strictly ascending by numeric/lexicographic `acpCode` (ties broken by club name).
- **Single-fetch Calendar filtering:** `/calendar` (`CalendarSchedule.astro`) calls `listEvents({ locale })` once for the region, merges `[Brevly events + external events]` sorted chronologically by `dateStart`, and runs URL filters (`month`, `distance`, `type`, `weekends`, `open`) in memory. `?open=1` matches **only Brevly events currently open for registration**.
- **External event state & click priority (shared in `src/components/common/event-helpers.ts`):**
  1. `status === 'cancelled'` or `'postponed'` → `CANCELLED` / `POSTPONED` chip; links to `announcementUrl` (`ArrowUpRight`) if present, else static `<div>`.
  2. `resultsUrl` present → links to `resultsUrl` (`target="_blank" rel="noopener noreferrer"`, `ArrowUpRight`); `FINISHED` chip + `Results` sublabel.
  3. Past (`today > dateEnd`) without `resultsUrl` → `FINISHED` chip; links to `announcementUrl` (`ArrowUpRight`) if set, else static `<div>`.
  4. Upcoming/current (`today <= dateEnd`) with `announcementUrl` → links to `announcementUrl` (`ArrowUpRight`); **no `StatusChip` (`status: undefined`)** + countdown sublabel (`in 12 days`).
  5. Upcoming/current (`today <= dateEnd`) without `announcementUrl` → static non-clickable `<div>` (no hover state, empty `18×18` action slot); **no `StatusChip` (`status: undefined`)** + countdown sublabel (`in 33 days`).
- For external Fests (`FestTile.astro` / `hnnzt`): omit `StatusChip` when upcoming/open (render `CANCELLED` / `POSTPONED` / `FINISHED` only when applicable) and append an external link cue (`↗`) to the bottom window label when linked.

### UI Components & Pages

- `StatusChip.astro`: Keep existing states unchanged (do **not** add an `external` chip state).
- `EventRow.astro` (`EeBRi`): Align to `EeBRi` (`Date` column `w-12` / `48px`, row `gap-4` / `16px`, `px-5 py-4`). On `sm:`+, place right-hand metadata on one horizontal reading line with fixed-width slots so columns stay aligned when status or action icon is hidden:
  - `Distances`: `sm:min-w-[82px] justify-end`
  - `State` (`flex items-center gap-3`): `Status Slot` (`sm:w-[124px] h-[22px] flex items-center justify-end`) + `Countdown` (`sm:w-[84px] text-right`)
  - `Action Slot` (`size-[18px] shrink-0 flex items-center justify-center`): `ChevronRight` (`18px`) for Brevly events, `ArrowUpRight` (`18px`) for linked external events, or an empty `18×18` slot when unlinked.
- `FestTile.astro` (`E4CPth` / `hnnzt`): Accept normalized directory event union (`source: 'brevly' | 'external'`). External fests omit `StatusChip` when active/upcoming, open external links in a new tab (`target="_blank" rel="noopener noreferrer"`), or render a static `<div>` when unlinked.
- `YearOverview.astro`: External rides highlight their dates identically in the 12-month grid; clicking an external ride's day cell links to `#event-ext-{slug}` (or `?month=YYYY-MM#event-ext-{slug}` when filtered by another month) instead of `/events/...`.
- `ClubCard.astro` (`hvgxD` / `mDtAc`): Update card spacing (`p-6 gap-[18px]`); render top `Platform Row` (`h-[22px] gap-1.5`) with `ACP {acpCode}` pill (`px-[9px] py-1 text-[10px] font-bold tracking-[0.6px]`), `ON BREVLY` pill (`circle-check` `11px` + `ON BREVLY`, rendered **only** for Brevly clubs), spacer, and `ArrowUpRight` (`16px`, rendered **only** for linked external clubs). Update `Head` (`gap-3.5`): `48×48` (`size-12`) logo/initials circle (`17px` `font-black leading-none`, optically centered via `.font-heading`), allow **two-line** club names (`20px` `leading-[1.15] line-clamp-2`), and optional `city` (`13px`). Link to `/clubs/{id}` for Brevly clubs, new-tab `externalUrl` for linked external clubs, or static `<div>` when unlinked.
- `ClubTile.astro` (`zRlmZ` / `yy7MA`): Switch to vertical layout (`p-5 gap-3`): top `Platform Row` (`h-[22px] gap-1.5`) with `ACP {acpCode}` pill + `ON BREVLY` pill (Brevly clubs only) + spacer + `{N} events` (`12px`) + `ArrowUpRight` (`15px`, linked external clubs only); `Head` row (`gap-3.5`) with `48×48` (`size-12`) optically centered initials/logo (`17px`), **two-line** club name (`17px` `leading-[1.2] line-clamp-2`), and right-aligned `NEXT` + date pill.
- `ClubHeader.astro` (`DcNuR`): Render a `112×112` (`size-28`) optically centered 2-letter initials circle (`36px` `font-black leading-none`) when `logoUrl` is absent.
- `CalendarSchedule.astro` (`yqjPc` / `AH4z2`): Reorder sections so **`YearOverview` renders above `CalendarFinder`** (`FlagshipSlider` → `YearOverview` → `CalendarFinder` → `Results Header` → `Columns`), including in the degraded `DataNotice` state when external events are present. Omit unlinked external events from JSON-LD `ItemList`.
- `Navbar.astro` (`SldPJ`): Unify `signInClass` height/padding from `h-10 px-5` to `h-9 px-4` (`36px` height matching the `36px` logo plate and `size-9` theme toggle).
- Merged live surfaces: `/calendar` (`CalendarSchedule.astro`), `/clubs` (`ClubsDirectoryIsland.astro` + `ClubsInNumbers.astro`), Home (`NextStarts.astro`, `ClubsSection.astro`, and the 3 live counts in `SeasonStats.astro`), and `404` (`NotFoundNextStarts.astro`). On cold Brevly failure, each surface renders `DataNotice` above available external entries.

## 3. Execution Tasks (The "Checklist")

Executed in two PRs via tickets [`0032-01`](../tickets/0032-01-worker-rpc-cache-and-directory-merger.md) (Phases 1–2) and [`0032-02`](../tickets/0032-02-national-directory-ui-and-design-alignment.md) (Phase 3).

### Phase 1: Worker RPC Cache

- [ ] Add `cache?: CacheStorage` option and Cloudflare Workers Cache API (`caches.open('brevly-rpc-v1')`) support to `src/lib/brevly/client.ts` (`15m`/`24h` for list/region RPCs, `2m`/`1h` for detail/startlist/result RPCs).
- [ ] Add Vitest unit tests covering fresh cache hits, stale-if-error fallback when upstream fails, cold miss `unavailable` pass-through, and zero caching of `not_found`/errors.

### Phase 2: External Data & Directory Merger

- [ ] Add Zod-validated `externalClubs` and `externalEvents` collections + getters in `src/content.config.ts` backed by empty `rbelby/data/external-clubs.json` and `rbelby/data/external-events.json`.
- [ ] Build `src/lib/directory/` merger: Brevly `acpCode` hydration via cached `getClub`, strict ascending `acpCode` club sort & deduplication, auto-derived external `eventsCount`/`nextStartDate`, merged season events + in-memory filter helper (`?open=1` Brevly-only), and fixture/test coverage.
- [ ] Add Vitest unit tests in `src/lib/directory/*.test.ts` and `src/components/common/event-helpers.test.ts` covering all 5 external event priority states, club deduplication, ACP code sorting, and cold-outage degradation.

### Phase 3: UI Components & Surfaces

- [ ] Add localized i18n strings (`ru`, `be`, `en`) for `ON BREVLY`, `ACP` code prefix, and `Results` sublabel (`src/i18n/locales/*.json`), keeping `StatusChip.astro` states unchanged (no `external` chip).
- [ ] Update `EventRow.astro` (horizontal fixed-width right slots per `EeBRi` / `FdELV`), `FestTile.astro` (`hnnzt`), `ClubCard.astro` (`hvgxD` / `mDtAc`), `ClubTile.astro` (`zRlmZ` / `yy7MA`), `ClubHeader.astro` (`DcNuR` `112×112` initials circle), `YearOverview.astro` (`#event-ext-{slug}` anchors), and `Navbar.astro` (`36px` Sign In height per `SldPJ`).
- [ ] Switch `CalendarSchedule.astro` (`YearOverview` above `CalendarFinder`, single-fetch in-memory filtering, JSON-LD `ItemList`), `ClubsDirectoryIsland.astro`, `ClubsInNumbers.astro`, `NextStarts.astro`, `ClubsSection.astro`, `SeasonStats.astro`, and `NotFoundNextStarts.astro` to the merged directory helpers.
- [ ] Run `npm run format`, `npm run check`, `npm run tests`, and `npm run build`; verify sample fixture mode and live `wrangler dev` locally.

## 4. Drafts & Notes (Living Document)

- **Stage 1 design alignment synced:** Updated to match the operator-reviewed `design/rbelby.pen` revisions (`ON BREVLY` badge only for Brevly clubs, no `EXTERNAL` labels site-wide, horizontal `Event / Row` slots, top `Platform Row` + `48×48` logos + 2-line names on club cards/tiles, `36px` Nav buttons, `YearOverview` above `Finder` on `/calendar`).
- **Improvement logged for Brevly public API (Brevly spec `0095`):** `ListClubs` (`brevly.public.v1.PublicClubSummary`) currently omits the club's ACP number (`code`), forcing `rbel.by` to make parallel cached `GetClub` calls to read `PublicClub.code` for strict `acpCode` sorting and deduplication. Add `optional string code = 7;` to `PublicClubSummary` so `ListClubs` supplies it in one RPC.
