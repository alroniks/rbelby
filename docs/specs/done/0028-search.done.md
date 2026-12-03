# Feature Spec: 0028 - Site Search

## 1. Context & Specification (The "What")

- **Goal:** Provide fast, unified `/search` across events, clubs, and Learn guides across `ru`, `be`, and `en` without client-side WASM bundles or exposing internal data-source differences between Brevly and external directory entries.
- **User Flow:**
  - _Visitor on Navbar or `404`:_ Taps the header search icon button to open `/search`, or submits the `404` search box directly to `/search?q=...`.
  - _Landing on `/search` with an empty query:_ Sees the autofocused `64px` search bar, quick-jump suggestion chips (`200 km`, `300 km`, `Fest`, `Minsk`, `Rules`), and the 5 localized Guide links alongside the right sidebar (`Looking for a ride?` → `/calendar`, plus `AlertsCard`).
  - _Visitor with a query `?q=...`:_ Sees total match count (`N results for "query"`), scope tabs (`ALL`, `EVENTS`, `CLUBS`, `GUIDE`), grouped results in the main column, and `"See all N →"` links to switch `?q=...&tab=...`.
- **Design:** `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `rbel.by Screen: Search` (`e3N9HK`), including `Search Head` (`HbdNU`), `Group · CLUBS` (`cYixA` / `QghPn`), `Group · GUIDE` (`s6VGTQ`), and sidebar `Tips` (`JniXn`) + `Alerts` (`weRBZ`).
- **Affected Areas:** `src/pages/search/index.astro`, `src/pages/be/search/index.astro`, `src/pages/en/search/index.astro`, `src/components/search/` (new), `src/components/Navbar.astro`, `src/components/common/NotFoundPage.astro`, `src/i18n/locales/`.

## 2. Technical Plan (The "How" for this specific feature)

- **Pure Cloudflare Worker SSR (`prerender = false`):** Execute search entirely server-side on `GET /search` (`ru`), `/be/search` (`be`), and `/en/search` (`en`) with zero client WASM or UI frameworks ([CONSTITUTION.md](../../CONSTITUTION.md)).
- **Scopes & Tabs (`?tab=all|events|clubs|guide`):**
  - `ALL` (default): shows all available groups (`EVENTS`, `CLUBS`, `GUIDE`), capped at **5 items per group** with a `"See all N →"` link switching to `?q=...&tab=events|clubs|guide`. Dedicated tabs show all matching items in that group.
  - `RIDERS` (`0026`) and `STORIES` (`0027`) tabs stay hidden until those specs ship; when `0027` adds Journal on D1, search extends server-side without changing URL contracts.
- **Data Sources & Matching (`src/components/search/search.ts`):**
  - **Events:** Query the current ACP season via `listDirectoryEvents({ locale, now })` (already Worker-cached for 15 min per [ADR-0005](../../adr/0005-external-directory-supplement-and-rpc-cache.md)). Match case-insensitively across `name`, `clubName`, `startPlace`, `distancesKm` (e.g. `"300"` / `"300 km"`), and canonical/localized `type` tokens (`brevet`, `fleche`, `fest`, `"бревет"`, `"флеш"`, `"фест"`, etc.). Render rows with shared `EventRow.astro` (`variant="calendar"`) so Brevly and external events obey the exact same rules (no `EXTERNAL` badges, `_blank` + `ArrowUpRight` when linked, static when unlinked).
  - **Clubs:** Query `listDirectoryClubs({ locale, seasonYear, now })`. Match across `name`, `city`, and `acpCode` (`"520002"`). Render compact horizontal rows per `QghPn`: `44×44` initials tile, club name, `ON BREVLY` pill on Brevly-managed clubs only, `ACP 520xxx · [City · ]{N} events` subtitle, and trailing `ChevronRight` (`/clubs/{id}`), `ArrowUpRight` (`externalUrl` `_blank`), or empty `18×18` slot (unlinked external).
  - **Guide:** Read localized `learn` entries from `astro:content` (`getCollection('learn')` filtered to active locale). Match against `title`, `description`, markdown headings, and plain-text body, returning clean matched-context excerpts (`~140` chars) linking to `/learn/{slug}`.
- **Entry Points & Degraded / SEO Handling:**
  - `Navbar.astro`: add the `36×36` circular Search link button (`XXznN`, solid `bg-brand-ink text-brand-on-ink` when active on `/search`) + mobile drawer Search entry.
  - `NotFoundPage.astro`: point the hero search `<form action>` from `/calendar` to localized `/search`.
  - Cold Brevly outage (`!eventsResult.brevlyAvailable || !clubsResult.brevlyAvailable`): show inline `DataNotice` above available external events/clubs and `Guide` matches when `?q=` is present.
  - Sidebar `AlertsCard`: keep `Subscribe (iCal)` hidden until Brevly `0095`, matching `/calendar`.
  - SEO: indexable canonical `/search` (with `hreflang` alternates) when `?q=` and `?tab=` are absent; emit `<Layout noindex>` whenever `?q=` or `?tab=` is set so query URLs are never indexed.

## 3. Execution Tasks (The "Checklist")

- [x] Build pure TypeScript search matcher, tokenizer, and markdown plain-text excerpt helper in `src/components/search/search.ts` + Vitest unit tests in `src/components/search/search.test.ts`.
- [x] Add localized i18n keys (`ru`, `be`, `en`) for search head, tabs, group headers, empty query suggestions, no-results state, and sidebar card (`src/i18n/locales/*.json`).
- [x] Build `src/components/search/SearchPage.astro` (matching `e3N9HK`: `Search Head`, `Tabs`, `EVENTS`/`CLUBS`/`GUIDE` groups, empty-query state, zero-results state, and sidebar) plus SSR routes `src/pages/search/index.astro`, `src/pages/be/search/index.astro`, and `src/pages/en/search/index.astro`.
- [x] Wire `Navbar.astro` (`36×36` search button + mobile drawer link) and `NotFoundPage.astro` (`action={translatePath('/search', lang)}`).
- [x] Run `npm run format`, `npm run check`, `npm run tests`, and `npm run build` and verify `/search`, `/be/search`, and `/en/search` locally.

## 4. Drafts & Notes (Living Document)

- Decision lock-in (2026-12-03): Pure Worker SSR over Pagefind hybrid; unified Brevly + external results with zero `EXTERNAL` labels; `ALL` tab capped at 5 items per group; `noindex` on `?q=` / `?tab=`; empty `q` displays quick suggestion chips + Guide links without running unnecessary directory RPCs.
