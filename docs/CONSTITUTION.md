# Randonneurs Belarus (rbelby) Constitution

This document is the **ultimate source of truth** for the core principles, architecture, and technical constraints of the Randonneurs Belarus website.

## I. Core Principles

### 1. Content as Data (Brevly + EmDash CMS + `rbelby/` Content Directory)

Per [ADR-0003](adr/0003-live-data-from-brevly.md), [ADR-0005](adr/0005-external-directory-supplement-and-rpc-cache.md), [ADR-0006](adr/0006-curated-regional-season-stats.md), and [ADR-0007](adr/0007-emdash-cms-editorial-persistence.md), live event data (regions, Brevly-hosted clubs, events, tracks, startlists, results, riders) MUST come from Brevly's public read API (`brevly.public.v1`) through the single client in `src/lib/brevly/`. Non-Brevly Belarusian ACP clubs (`external_clubs`) and rides (`external_events`) are stored in EmDash CMS on Cloudflare D1 (`DB`: `rd-store`) for list and count views only, without internal `/clubs/[id]` or `/events/[id]` detail pages. Dynamic CMS collections and media managed in EmDash (`/_emdash/admin`, `/_emdash/api/mcp`) run in local development and production (`ws-rbelby`), backed by Cloudflare D1 (`DB`: `rd-store`) and R2 (`MEDIA`: `rd-media`) with Astro sessions stored in KV (`KV`: `rd-cache`) per [ADR-0007](adr/0007-emdash-cms-editorial-persistence.md) (omitted on `ws-rbelby-dev` when `CLOUDFLARE_ENV=dev`), while Learn guides (`rbelby/learn/`), authors, and flat per-locale site config—including curated regional/seasonal summary statistics in `rbelby/site/` per ADR-0006—remain in the `rbelby/` markdown/json directory unless explicitly migrated later. The Astro website is a presentation layer for all sources. No content should be hardcoded in the UI components. Registration and every account action link to brevly.app.

### 2. Internationalization (i18n)

Support for English, Russian (default), and Belarusian is mandatory. All user-facing UI text MUST be localized using keys in `src/i18n/locales`. Translations of vault content live next to the Russian source as separate markdown files, edited in the repo; there is no external translation service. Native directory-based routing (e.g., `/be/`) is used.

### 3. SEO and Semantic Data

Every page MUST be SEO-optimized. All data exposed on the website (events, routes, authors) MUST be marked up via JSON-LD based on exact Schema.org definitions.

### 4. UI and Styling Conventions

Use Tailwind CSS 4 utility classes. Avoid global CSS where possible. **`.tsx`/`.jsx` files, React islands on public routes, and similar UI frameworks (Vue/Svelte) are strictly forbidden**, enforced by `scripts/check-no-react-ui.mjs` in `npm run check`. Per [ADR-0007](adr/0007-emdash-cms-editorial-persistence.md), `@astrojs/react`, `react`, and `react-dom` are permitted **exclusively** in `package.json` and `astro.config.mjs` as peer dependencies required by EmDash's built-in `/_emdash/admin` SPA. Use `.astro` components exclusively for public UI layout. Client-side interactivity MUST be handled via vanilla JavaScript. No UI kits (Preline, Flowbite, …): Tailwind utilities and small vanilla scripts only.

### 5. Server-Rendered, Cached, Minimal JS

Pages are prerendered by default; detail pages with live data render on demand on Cloudflare Workers, and live parts of list pages are `server:defer` islands. Filters and state live in the URL and are resolved server-side. Brevly GET RPC responses are cached in the Worker Cache API (`15 min` for list/region RPCs and `2 min` for detail/startlist/result RPCs, with stale-if-error fallback per [ADR-0005](adr/0005-external-directory-supplement-and-rpc-cache.md)). Keep client-side JavaScript to an absolute minimum to ensure fast load times and better search engine indexing. On a cold cache miss when Brevly is unavailable, live sections show `DataNotice` above any external directory entries, never a broken page.

## II. The Data Pipeline & Architecture

Two sources feed one Astro site:

1. **Live data (Brevly)**: Club organizers manage events in Brevly. `src/lib/brevly/` wraps the generated ConnectRPC client for `buf.build/brevlylabs/public` with Worker Cache API edge caching; pages read via it (or `src/lib/directory/` where merged with external records), never `fetch` directly. Brevly's numeric public IDs are the URLs (`/events/{id}`, `/clubs/{id}`).
2. **Editorial & site configuration (`rbelby/`) + external directory (`EmDash`)**: Writers add Learn markdown or JSON (`rbelby/data/authors.json`, flat per-locale site config in `rbelby/site/` per [ADR-0004](adr/0004-flat-per-locale-site-config.md)) to `rbelby/`, while `external_clubs` and `external_events` live in EmDash CMS (`src/live.config.ts`, seeded via `.emdash/seed.json` and synced from Google Sheets via `npm run sync:external` per [ADR-0005](adr/0005-external-directory-supplement-and-rpc-cache.md) and [ADR-0007](adr/0007-emdash-cms-editorial-persistence.md)). `src/content.config.ts` validates static repo collections with `zod` at build time, while `src/lib/directory/` validates live EmDash entries at request time.
3. **Rendering**: Astro on Cloudflare Workers (`@astrojs/cloudflare`); editorial routes are prerendered, live detail routes render on request, live list blocks are server islands. State is URL-driven and server-rendered.

## III. Tech Stack

- **Routing & Rendering**: Astro 7.x on Cloudflare Workers (`@astrojs/cloudflare`, `output: 'server'`, `src/worker.ts` on `ws-rbelby` and `@astrojs/cloudflare/entrypoints/server` on `ws-rbelby-dev`), file-based routing via `src/pages/`, with static editorial/dev routes explicitly marked `export const prerender = true`.
- **Live Data**: Brevly public read API (ConnectRPC, `brevly.public.v1`).
- **Styling**: Tailwind CSS 4 (via Vite plugin).
- **Interactivity**: Vanilla JavaScript on all public routes (`@astrojs/react` permitted strictly as an EmDash `/_emdash/admin` peer dependency per [ADR-0007](adr/0007-emdash-cms-editorial-persistence.md)).
- **Content Management**: Brevly for onboarded event data; EmDash CMS (`emdash` + `@emdash-cms/cloudflare`) in local dev and production (`ws-rbelby`) on Cloudflare D1 (`DB`: `rd-store`), KV (`KV`: `rd-cache`), and R2 (`MEDIA`: `rd-media`) for dynamic CMS collections and sessions (`ws-rbelby-dev` runs without EmDash or bindings); Markdown and JSON in `rbelby/` for Learn guides and per-locale Site Config.
- **Translation**: in-repo files (`src/i18n/locales/*.json`, `rbelby/site/{ru,be,en}/`, `rbelby/learn/{be,en}/`).
- **Package Manager**: npm (Node.js 22, `.node-version`).
- **Checks**: `npm run check` (Prettier + `scripts/check-tokens.mjs` + `scripts/check-no-react-ui.mjs` + `astro check`), Vitest for unit tests.
- **Changelog & Versioning**: Changesets (`@changesets/cli`) using semantic PR descriptions over conventional commits (ADR-0001).

## IV. Debt & Future Considerations

- **Brevly API gaps**: Live per-entity blocks and fields Brevly doesn't expose yet stay hidden (or show an explicit `Soon` placeholder on shared directory cards) until upstream adds them (see Brevly spec 0095 and `docs/specs/README.md`), while regional and completed-season overview statistics may read curated values from `rbelby/site/` per [ADR-0006](adr/0006-curated-regional-season-stats.md) until tracked endpoints ship (`0031-01`).
- **Testing**: Only the Brevly API client is unit-tested; pages are verified by `astro check` and the build.

## V. Governance

- **Architecture Decision Records (ADRs)**: All major architectural decisions must be documented in `docs/adr/`. Once an ADR becomes active, this constitution is updated to reflect the new state.
- **Amendment Procedure**: Changes to these principles require agreement from core maintainers and updating this constitution document based on an approved ADR.
- **Compliance Review**: Every pull request must be reviewed to ensure public UI adheres strictly to Astro, vanilla JS, and Tailwind constraints. No `.tsx`/`.jsx` files or React imports in `src/` or on public routes may be approved (`@astrojs/react` is confined to `package.json` and `astro.config.mjs` for `/_emdash/admin` per [ADR-0007](adr/0007-emdash-cms-editorial-persistence.md)).
