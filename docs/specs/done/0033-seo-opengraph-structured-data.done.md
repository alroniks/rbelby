# Feature Spec: 0033 - Technical SEO, OpenGraph & Structured Data

## 1. Context & Specification (The "What")

- **Goal:** Complete technical SEO, OpenGraph unfurling, Schema.org JSON-LD, and crawler endpoints before public launch on `rbel.by`, while cleanly separating Brevly-managed entities (which own canonical pages on `rbel.by`) from external directory entries (which are displayed in HTML lists and search results but do not own indexable detail pages).
- **User Flow:**
  - _Rider sharing any page in Telegram:_ `/` (Home), `/calendar`, `/events/{id}`, `/events/{id}/results`, `/results/{id}`, `/riders/{id}`, `/clubs`, `/clubs/{id}`, `/learn`, `/learn/{slug}`, and `/search` all unfurl with accurate title, description, localized `og:locale` (`ru_BY` / `be_BY` / `en_US`), and a `1200×630` OpenGraph preview image (`event.coverImageUrl` or localized default `/og-ru.png` / `/og-be.png` / `/og-en.png`).
  - _Search engine crawler:_ Reads `/robots.txt`, `/sitemap-index.xml`, and `/sitemap-live.xml`; discovers all localized `ru`/`be`/`en` routes via complete `hreflang` alternates (`x-default` → `ru`); indexes canonical detail pages (`/events/{id}`, `/clubs/{id}`, `/riders/{id}`, `/results/{id}`); ignores parameterized filter/query URLs via `noindex, follow`; and never encounters off-domain URLs inside Schema.org `ItemList` or XML sitemaps.
- **Design:** `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `Blocks · OpenGraph & Social` (`MUvNo`): `Block / Brand / OpenGraph Default` (`AFjW5` → `public/og-be.png`), `Block / Brand / OpenGraph Default · RU` (`SYwWn` → `public/og-ru.png`), and `Block / Brand / OpenGraph Default · EN` (`G59qUU` → `public/og-en.png`), all exported at `1200×630`.
- **Affected Areas:** `public/og-be.png`, `public/og-ru.png`, `public/og-en.png`, `src/lib/seo.ts` (new), `src/lib/seo.test.ts` (new), `src/layouts/Layout.astro`, `astro.config.mjs`, `src/pages/robots.txt.ts`, `src/pages/sitemap-live.xml.ts`, `src/components/home/HomePage.astro`, `src/components/calendar/CalendarPage.astro`, `src/components/calendar/CalendarSchedule.astro`, `src/components/event/EventPage.astro`, `src/components/event/event-page.ts`, `src/components/results/EventResultsPage.astro`, `src/components/results/RideResultPage.astro`, `src/components/rider/RiderPage.astro`, `src/components/club/ClubsDirectoryPage.astro`, `src/components/club/ClubDetailView.astro`, `src/components/learn/LearnHubPage.astro`, `src/components/learn/LearnDetailPage.astro`, `src/components/search/SearchPage.astro`, `src/components/common/EventRow.astro`, `src/components/common/FestTile.astro`, `src/components/club/ClubCard.astro`, and `src/components/home/ClubTile.astro`.

## 2. Technical Plan (The "How" for this specific feature)

- **Environment & Indexing Rules (Locked Decisions):**
  1. **`previewMode` is UI-only:** `rbelby/site/links.json` `previewMode` controls only the human-facing notice bar (`NoticeBar`). It MUST NOT force `noindex`, alter `robots.txt`, or exclude URLs from sitemaps.
  2. **Non-production isolation:** Only non-production deployments (`CLOUDFLARE_ENV === 'dev'` or non-`rbel.by` hostnames when serving `dev.rbel.by`) serve `Disallow: /` in `/robots.txt` and `<meta name="robots" content="noindex">`.
  3. **Brevly vs. External SEO boundary:**
     - Both Brevly and external events/clubs appear together in HTML lists (`/calendar`, `/clubs`, `/`) and `/search` (per [ADR-0005](../../adr/0005-external-directory-supplement-and-rpc-cache.md)).
     - External entries (`source === 'external'`) have **no detail pages on `rbel.by`** and MUST NOT be included in Schema.org `ItemList` JSON-LD or XML sitemaps.
     - Outbound external links (`EventRow`, `FestTile`, `ClubCard`, `ClubTile`, `SearchPage`) use `rel="noopener noreferrer nofollow"`.
  4. **Rider profile indexing:** `/riders/[id]` pages remain indexable (`index, follow`) and emit Schema.org `ProfilePage` JSON-LD so shared regional profiles can be discovered cleanly. (Since Brevly has no `ListRiders` RPC yet, `/riders/[id]` is omitted from `sitemap-live.xml` rather than probed by ID.)

- **Phase 1 — Centralized SEO Helper & `<head>` Micro-tags (`src/lib/seo.ts`, `src/layouts/Layout.astro`):**
  - Export `OG_LOCALE` (`ru: 'ru_BY'`, `be: 'be_BY'`, `en: 'en_US'`), `OG_ALTERNATE_LOCALES`, and `DEFAULT_OG_IMAGE_BY_LOCALE` (`{ ru: '/og-ru.png', be: '/og-be.png', en: '/og-en.png' }`) in one place (re-used by all pages instead of inconsistent per-module maps where `event-page.ts` / `club/format.ts` used `ru_RU` / `be_BY`).
  - Add `buildAlternateUrls(canonicalPath, origin, translatePath)` (producing `ru`, `be`, `en`, `x-default` → `ru`), `resolveDefaultOgImageUrl(lang, origin)`, and `serializeJsonLd(value)` (single `<`-escaped helper replacing per-component duplicates).
  - Add SEO props on `Layout.astro` (`canonicalUrl`, `alternateUrls`, `ogType`, `ogTitle`, `ogDescription`, `ogImage`, `ogImageAlt`, `robots` override e.g. `'noindex, follow'` vs `'noindex'`) with clean fallbacks:
    - Fallback `og:image`: `resolveDefaultOgImageUrl(lang, origin)` (`/og-ru.png`, `/og-be.png`, or `/og-en.png`) with `og:image:width="1200"`, `og:image:height="630"`, and `twitter:card="summary_large_image"`.
    - Fallback `og:locale` + `og:locale:alternate` for the remaining two site languages.
    - Icon links: wire existing `public/favicon.svg` (`type="image/svg+xml"`), `/rbel-icon.png` fallback, and `apple-touch-icon`.
    - Theme color meta tags matching light (`#F1E8D9` / `#FFFFFF`) and dark (`#12100F` / `#1B1816`) chrome (`media="(prefers-color-scheme: ...)"`).
  - Wire missing `og:*`, `twitter:*`, and `hreflang` on `/` (`HomePage`), `/calendar` (`CalendarPage`), `/clubs` (`ClubsDirectoryPage`), and `/clubs/[id]` (`ClubDetailView`), and standardize `noindex, follow` (keeping `canonical` on the base route) when filter/pagination/season query params are set (`/?filter=...`, `/calendar?...`, `/events/[id]/results?...`, `/riders/[id]?season=...`, `/search?...`).

- **Phase 2 — Schema.org JSON-LD Cleanup & Enrichment:**
  - **Fix `CalendarSchedule.astro` `ItemList`:** Filter `linkedListItems` strictly to `ev.source === 'brevly'` so off-domain Telegram/VK/Google Form URLs are never emitted as `ListItem.item.url` in JSON-LD, and populate `location` (`Place`, `addressCountry: 'BY'`) + `eventStatus` on each `SportsEvent`.
  - **`HomePage.astro`:** Add `potentialAction` (`SearchAction` targeting `/search?q={search_term_string}`) on `WebSite` and `logo` + `areaServed: 'BY'` on `SportsOrganization`.
  - **`CalendarPage.astro` & `EventResultsPage.astro`:** Emit `<head>` `CollectionPage` JSON-LD (`url`, `inLanguage`, and `about` linking results page to its `SportsEvent`).
  - **`EventPage.astro` / `event-page.ts`:** Add `inLanguage` and localized `/og-{lang}.png` fallback when `event.coverImageUrl` is absent in `buildSportsEventJsonLd`.
  - **`RideResultPage.astro`:** Add `WebPage` JSON-LD referencing the `SportsEvent` and canonical `/events/{id}/results` parent.
  - **`RiderPage.astro`:** Add `ProfilePage` JSON-LD with `mainEntity: Person` (`name`, optional `memberOf: SportsOrganization` referencing `/clubs/{id}`, and `sameAs` referencing `rider.globalProfileUrl` when present).
  - **`LearnDetailPage.astro`:** Add localized fallback `image` (`/og-{lang}.png`) and `mainEntityOfPage` on `Article` JSON-LD.

- **Phase 3 — Outbound `nofollow`, `/robots.txt`, and Sitemaps:**
  - Update external `<a>` elements in `EventRow.astro`, `FestTile.astro`, `ClubCard.astro`, `ClubTile.astro`, and `SearchPage.astro` from `rel="noopener noreferrer"` to `rel="noopener noreferrer nofollow"`.
  - Add `src/pages/robots.txt.ts` (`prerender = false`):
    - Returns `User-agent: *\nDisallow: /` on `dev.rbel.by` (or when `import.meta.env.SITE` / runtime request host is non-production `dev.rbel.by`).
    - Returns `User-agent: *\nAllow: /\nDisallow: /dev/\nDisallow: /be/dev/\nDisallow: /en/dev/\nDisallow: /_server-islands/` plus `Sitemap:` lines for `/sitemap-index.xml` and `/sitemap-live.xml` in production (`rbel.by`).
  - Update `astro.config.mjs`: add `/search/`, `/be/search/`, `/en/search/` to `@astrojs/sitemap` `customPages` and configure `i18n` (`defaultLocale: 'ru'`, `locales: { ru: 'ru-BY', be: 'be-BY', en: 'en-US' }`).
  - Add `src/pages/sitemap-live.xml.ts` (`prerender = false`):
    - Queries Brevly `listEvents` + `listClubs` via `src/lib/brevly` (zero external directory files, zero `getClub` fan-out), emits `ru`/`be`/`en` `<url>` entries with `<xhtml:link rel="alternate" hreflang="..." />` for `/events/{id}`, `/events/{id}/results` (when `resultsSummary?.published`), and `/clubs/{id}`. Reuses Worker cache / `Cache-Control: public, max-age=900`.

## 3. Execution Tasks (The "Checklist")

- [x] Add `src/lib/seo.ts` (locale maps, `DEFAULT_OG_IMAGE_BY_LOCALE`, `resolveDefaultOgImageUrl`, `buildAlternateUrls`, `serializeJsonLd`, Schema.org helpers) and unit tests in `src/lib/seo.test.ts`.
- [x] Upgrade `src/layouts/Layout.astro` with unified `<head>` SEO props (`canonical`, `hreflang`, `og:*`, `twitter:*`, localized `1200×630` `/og-{ru,be,en}.png` fallback, `theme-color`, `favicon.svg` + `apple-touch-icon`, `robots` directive) without gating indexing on `links.previewMode`.
- [x] Wire `Layout.astro` SEO metadata, `hreflang`, query-param `noindex, follow`, and enriched JSON-LD across `HomePage`, `CalendarPage`, `EventPage`, `EventResultsPage`, `RideResultPage`, `RiderPage`, `ClubsDirectoryPage`, `ClubDetailView`, `LearnHubPage`, `LearnDetailPage`, and `SearchPage`.
- [x] Filter `CalendarSchedule.astro` `ItemList` strictly to `source === 'brevly'` and add `nofollow` to outbound external event/club links in `EventRow`, `FestTile`, `ClubCard`, `ClubTile`, and `SearchPage`.
- [x] Implement `src/pages/robots.txt.ts`, `src/pages/sitemap-live.xml.ts`, and update `@astrojs/sitemap` in `astro.config.mjs` (plus `src/lib/redirects.test.ts` coverage confirming `/robots.txt`, `/sitemap-live.xml`, and `/og-{ru,be,en}.png` are never redirected).
- [x] Run `npm run format`, `npm run check`, `npm run tests`, and `npm run build` and verify rendered `<head>`, JSON-LD, `/robots.txt`, and `/sitemap-live.xml` with `BREVLY_FIXTURES=1`.

## 4. Drafts & Notes (Living Document)

- Decision lock-in (2026-12-03):
  - `previewMode` is strictly a human UI banner flag and must never block crawlers.
  - `public/og-be.png`, `public/og-ru.png`, and `public/og-en.png` (`1200×630`) are designed and exported solely via `design/rbelby.pen` (`AFjW5`, `SYwWn`, `G59qUU`).
  - `/riders/[id]` stays indexed (`ProfilePage` + `Person`) to support rich social sharing and discovery of regional rider profiles.
