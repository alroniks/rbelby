# Feature Spec: 0020 - Vault Cleanup & Redirects

## 1. Context & Specification (The "What")

- **Goal:** Remove everything Brevly now owns along with legacy M0 routes/assets, and keep old links working with Cloudflare Workers-safe 301 redirects.
- **User Flow:** _Visitor:_ opens an old link (`/events/minskaya-krugosvetka-2026`) → 301-lands on `/calendar`, while live `/events/42` continues to render the event page.
- **Affected Areas:** `rbelby/`, `src/content.config.ts`, `src/pages/`, `src/styles/global.css`, `src/middleware.ts`, `scripts/`, `package.json`.

## 2. Technical Plan (The "How" for this specific feature)

- **Delete:**
  - Vault files: `rbelby/events/`, `rbelby/routes/`, `rbelby/journal/`, `rbelby/data/clubs.json`, `rbelby/data/riders.json`, `rbelby/.templates/{brevet,route}-template.md`, `rbelby/Бреветы.base`, `rbelby/Маршруты.base` (keep `rbelby/data/authors.json`, `rbelby/site/`, `rbelby/learn/`).
  - Collections in `src/content.config.ts`: `events`, `routes`, `clubs`, `journal` (journal returns with spec 0027).
  - Legacy pages (root `ru`, `/be/`, `/en/`): old `events/index.astro` and `events/[...slug].astro` (preserve live numeric `events/[id].astro` from `0022`), `routes/`, `journal/`, `riders/`, `about.astro`, `rules.astro`, `faq.astro`, `privacy.astro`, `terms.astro`, plus any M0-only components used exclusively by those pages. History is not migrated: Brevly holds it.
  - Legacy icons & CSS aliases: `src/components/Icon.astro`, `src/data/icons.json`, `scripts/extract-icons.ts`, `predev`/`prebuild` scripts and `griddy-icons` dependency in `package.json`, and the `/* legacy, removed in 0020 */` token aliases in `src/styles/global.css`.
- **Workers-safe 301 Redirects (all locale prefixes `""`, `"/be"`, `"/en"`):**
  - Implement in Astro middleware (`src/middleware.ts`, keeping route-param guards intact) rather than static `_redirects` wildcards so numeric live routes (`/events/\d+` from `0022`, `/clubs/\d+` from `0023`) are never shadowed:
    - `/events` and `/events/<non-numeric-slug>` → 301 `/calendar` (numeric `/events/\d+` passes through to `EventPage`)
    - `/routes` and `/routes/*` → 301 `/calendar`
    - `/clubs/<non-numeric-slug>` → 301 `/clubs/<id>` via hand-kept slug → Brevly ID map, else `/clubs` (numeric `/clubs/\d+` passes through)
    - `/riders` and `/riders/*` → 301 `/`
    - `/journal` and `/journal/*` → 301 `/` (until Spec `0027`)
    - `/about` → 301 `/learn/about`, `/rules` → 301 `/learn/rules`, `/faq` → 301 `/learn/faq`
    - `/privacy` → 301 `BREVLY_URLS.privacy`, `/terms` → 301 `BREVLY_URLS.terms`

## 3. Execution Tasks (The "Checklist")

- [x] Delete the vault files, collections, legacy pages, and M0-only components listed above.
- [x] Implement and unit-test Workers-safe 301 redirect resolver in Astro middleware (`src/middleware.ts`) across all 3 locales, verifying numeric `/events/\d+` and `/clubs/\d+` pass through untouched.
- [x] Club slug → Brevly ID map (filled once BY clubs are in Brevly; until then `/clubs`).
- [x] Remove legacy token aliases in `src/styles/global.css`, `src/components/Icon.astro`, `src/data/icons.json`, `scripts/extract-icons.ts`, `predev`/`prebuild` scripts, and `griddy-icons` from `package.json`.
- [x] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.

## 4. Drafts & Notes (Living Document)

- Blocked by: 0025 (Learn pages must exist before removing `/about`, `/rules`, `/faq`; `0021`, `0022`, `0023`, `0024`, and `0031` are done).
- Ticket `0020-01` (switching internal links from `/events` to `/calendar`) is decoupled and ready immediately because `/calendar` and `/events/[id]` are already live in production.
