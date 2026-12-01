---
id: 0019-03
spec: 0019
title: Common blocks, site config and notice bars
status: ready
depends_on: [0019-02]
scope:
  - rbelby/site/**
  - astro.config.mjs
  - src/config.ts
  - src/content.config.ts
  - src/components/common/**
  - src/components/PageHeader.astro
  - src/components/Footer.astro
  - src/layouts/Layout.astro
  - src/pages/**
  - src/i18n/locales/*.json
---

# 0019-03: Common blocks, site config and notice bars

## Goal

The shared blocks every later page spec composes from exist, and regional shell copy and links live in flat per-locale files under `rbelby/site/`.

## Read first

- `GLOSSARY.md` and `docs/adr/0004-flat-per-locale-site-config.md`.
- `docs/specs/0019-brand-theme-common-blocks.md` (Footer, Notice Bar, Preview notice, Common blocks, Site config).
- `design/rbelby.pen`, `Blocks · Common` (`M4N0w`) and `Blocks · Home & cards` (`G8eKeG` for `Distance Badge` and `Status Chip`). Inspect via the `pencil` MCP server tools.

## Do

1. **Flat Site Config (`rbelby/site/`, ADR-0004):**
   - Keep every JSON file at **2 nesting levels max**:
     - `rbelby/site/links.json`: `{ noticeEnabled: false, email, chat, tribute, socials: { telegram, instagram, strava } }`.
     - `rbelby/site/{ru,be,en}/shell.json`: `{ notice, mission, rideTitle, rideLinks, learnTitle, learnLinks, aboutTitle, aboutLinks }`, where each link item is either `{ label, href }` or `{ label, soon: true }` (never both; validated strictly in Zod).
   - Define validated collections in `src/content.config.ts` (`siteLinks` and `siteShell`, plus a small typed helper that resolves `lang` with fallback to `ru`). Validate `notice` in Zod so only plain text plus at most one `[label](href)` link is accepted (no raw HTML, no second link).
   - Remove `SITE_LINKS` from `src/config.ts` (keep `BREVLY_URLS` and add the canonical production `BREVLY_PROD_API_URL = 'https://brevly.app/api'`).
   - Update `src/components/Footer.astro` to read `links` and `shell` from `rbelby/site/`:
     - `"Support Brevly"` links to `links.tribute`.
     - Link `href`s resolve by scheme (`/...` via `useTranslatedPath(lang)`, `http(s)://` with `target="_blank" rel="noopener noreferrer"`, `mailto:` as-is).
     - Items with `soon: true` render as non-clickable `<span class="text-brand-on-ink-muted/50">` text followed by a subtle pill badge (`border border-brand-on-ink/20 rounded-pill px-1.5 py-0.5 text-[10px] font-bold tracking-[0.8px] uppercase text-brand-on-ink-muted/70`) showing localized `t('common.soon')` (`СКОРО` / `ХУТКА` / `SOON`).

2. **Notice Bar (`RCk3a`) & Preview Notice (`src/components/common/NoticeBar.astro` + `Layout.astro`):**
   - **Site Notice Bar:** rendered above `<Navbar />` in `Layout.astro` when `links.noticeEnabled` is `true` and `shell.notice` is non-empty. Lime `Megaphone` icon, `font-semibold` text, optional `text-brand-highlight` link, and dismiss `X` button.
   - Dismissal is stored in `localStorage` keyed by a deterministic hash of the canonical `ru` `shell.notice` text (so dismissing in one locale keeps it dismissed across `ru`/`be`/`en`), and hidden before first paint via `<script is:inline>` in `Layout.astro` (re-applied on `astro:after-swap`) to prevent layout shift.
   - **Preview Notice:** fixed, non-dismissable bar stacked above any site notice whenever `(import.meta.env.BREVLY_API_URL ?? process.env.BREVLY_API_URL) !== BREVLY_PROD_API_URL` (missing counts as non-production until 0031). Styled with `.on-dark bg-brand-ink-deep border-b border-brand-on-ink/15` and localized text from `src/i18n/locales/*.json`.

3. **Common blocks in `src/components/common/`** (semantic tokens only, no hardcoded copy):
   - `PageHeader.astro` (`TNL1O`): sand band (`bg-brand-band`), optional `breadcrumbs` prop (passed to `Breadcrumbs`), uppercase Overpass `title`, optional `lead`, and optional `<slot name="actions" />`.
   - `SectionHeader.astro` (`ZDAR5`): `{ eyebrow?: string; title: string; viewAllLabel?: string; viewAllHref?: string }` plus an optional `<slot />` on the right.
   - `Breadcrumbs.astro` (`Wkxfn`): accepts crumbs after Home, auto-prepends localized `Home` (`translatePath('/')`), renders the last item with `aria-current="page"`, and emits `BreadcrumbList` JSON-LD with absolute URLs resolved against `Astro.site ?? Astro.url.origin`.
   - `Pagination.astro` (`o2l4i`): `{ page: number; total: number; buildHref: (page: number) => string }`. Renders nothing when `total <= 1`; truncates with `…` into a 7-slot window (`1 … p-1 p p+1 … total`) when `total > 7`; `buildHref(1)` omits `?page=1`.
   - `CtaBand.astro` (`QT5d9`): `.on-dark bg-brand-ink` card with `title`, optional `description`, and `Button` (`variant="cta-on-dark"`).
   - `DataNotice.astro` (`HUlkO`): warn card (`bg-status-warn-bg border-status-warn text-status-warn`), `CloudOff` icon, localized default `title` and truthful `body` (no fake cached timestamp, per ADR-0003), and a current-URL `"Try again"` link (`RotateCw`), all overridable via props.
   - `EmptyState.astro` (`yHKxe`): surface card with 64×64 accent-tint icon circle, uppercase Overpass `title`, optional `description`, and optional `<slot name="actions" />` (or primary/secondary button props).
   - `DistanceBadge.astro` (`bRD6V`): `{ distance: number }` → `${distance} KM` (plain uppercase `KM`). Band colours: `< 300 → bg-dist-200 text-brand-on-accent`, `300–399 → bg-dist-300 text-brand-on-ink`, `400–599 → bg-dist-400 text-rb-paper`, `600–999 → bg-dist-600 text-rb-paper`, `1000+ → bg-dist-1000 text-rb-paper` (ensures WCAG contrast in both light and dark mode; do not stack manual asymmetric vertical padding on top of `.heading-nudge`).
   - `StatusChip.astro` (`tbgYa`): 9 states (`open`, `soon`, `registered`, `cancelled`, `postponed`, `live`, `finished`, `otl`, `dnf`; no `full` per Decision 05), matching the icons and semantic fills in `rbelby.pen` with localized default labels in `locales/*.json` (and optional `label` override).
   - `SupportCard.astro` (`j5k4VZ`) and `SupportBand.astro` (`NKpva`): platform pitch copy from `locales/*.json`, plain `<a>` button linking to `links.tribute` (`target="_blank" rel="noopener noreferrer"`). Omit the USD amount selector on `SupportCard` (zero client-side JS).

4. **Migrate legacy `PageHeader` usages:**
   - Update all 14 existing pages importing `src/components/PageHeader.astro` (`description` → `lead`, omitting `breadcrumbs`) to import `src/components/common/PageHeader.astro`, and delete `src/components/PageHeader.astro`.

5. **Dev showcase page (`/dev/blocks`):**
   - Create `src/pages/dev/blocks.astro` rendering every common block (including all 9 `StatusChip` states, all 5 `DistanceBadge` bands, `Pagination` edge/middle windows, `NoticeBar` preview, `SupportCard`, `SupportBand`, etc.) so light/dark mode can be verified visually.
   - Add `<meta name="robots" content="noindex">` (via `Layout.astro` prop) and exclude `/dev/*` in `astro.config.mjs`'s `@astrojs/sitemap` `filter`.

## Don't

- Don't create `flagships.json`, `clubs-why-join.json`, `home.json`, `why-people-ride.json`, or `how-it-works.json` yet; specs `0021`, `0023`, and `0024` own those files.
- Don't build page-specific blocks (Hero, Event Row, etc.); those belong to `0021`–`0025`.
- Don't build the 404 page (`0019-04`).

## Acceptance

- [ ] Every block renders on `/dev/blocks` in light and dark mode; `/dev/blocks` carries `<meta name="robots" content="noindex">` and is excluded from `dist/sitemap-*.xml`.
- [ ] Malformed `rbelby/site/links.json` or `shell.json` (e.g. a notice with two links or a footer link with both `href` and `soon: true`) fails the build with a clear Zod error.
- [ ] Old `src/components/PageHeader.astro` is deleted and all legacy pages build cleanly against `src/components/common/PageHeader.astro`.
- [ ] `npm run format`, `npm run check`, and `npm run build` pass.
