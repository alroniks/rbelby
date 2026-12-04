# Randonneurs Belarus (rbelby) Constitution

This document is the **ultimate source of truth** for the core principles, architecture, and technical constraints of the Randonneurs Belarus website.

## I. Core Principles

### 1. Content as Data (Brevly + Obsidian Vault)

Per [ADR-0003](adr/0003-live-data-from-brevly.md), [ADR-0005](adr/0005-external-directory-supplement-and-rpc-cache.md), and [ADR-0006](adr/0006-curated-regional-season-stats.md), live event data (regions, Brevly-hosted clubs, events, tracks, startlists, results, riders) MUST come from Brevly's public read API (`brevly.public.v1`) through the single client in `src/lib/brevly/`. Non-Brevly Belarusian ACP clubs and rides are supplemented in `rbelby/data/external-clubs.json` and `rbelby/data/external-events.json` for list and count views only, without internal `/clubs/[id]` or `/events/[id]` detail pages. Editorial content (journal, Learn pages, authors, site config—including curated regional/seasonal summary statistics in `rbelby/site/` per ADR-0006) MUST live in the `rbelby/` markdown/json directory. The Astro website is a presentation layer for both. No content should be hardcoded in the UI components. Registration and every account action link to brevly.app.

### 2. Internationalization (i18n)

Support for English, Russian (default), and Belarusian is mandatory. All user-facing UI text MUST be localized using keys in `src/i18n/locales`. Translations of vault content live next to the Russian source as separate markdown files, edited in the repo; there is no external translation service. Native directory-based routing (e.g., `/be/`) is used.

### 3. SEO and Semantic Data

Every page MUST be SEO-optimized. All data exposed on the website (events, routes, authors) MUST be marked up via JSON-LD based on exact Schema.org definitions.

### 4. UI and Styling Conventions

Use Tailwind CSS 4 utility classes. Avoid global CSS where possible. **React (`.tsx`) and similar heavy frameworks (Vue/Svelte) are explicitly forbidden.** Use `.astro` components exclusively for UI layout. Client-side interactivity MUST be handled via vanilla JavaScript. No UI kits (Preline, Flowbite, …): Tailwind utilities and small vanilla scripts only.

### 5. Server-Rendered, Cached, Minimal JS

Pages are prerendered by default; detail pages with live data render on demand on Cloudflare Workers, and live parts of list pages are `server:defer` islands. Filters and state live in the URL and are resolved server-side. Brevly GET RPC responses are cached in the Worker Cache API (`15 min` for list/region RPCs and `2 min` for detail/startlist/result RPCs, with stale-if-error fallback per [ADR-0005](adr/0005-external-directory-supplement-and-rpc-cache.md)). Keep client-side JavaScript to an absolute minimum to ensure fast load times and better search engine indexing. On a cold cache miss when Brevly is unavailable, live sections show `DataNotice` above any external directory entries, never a broken page.

## II. The Data Pipeline & Architecture

Two sources feed one Astro site:

1. **Live data (Brevly)**: Club organizers manage events in Brevly. `src/lib/brevly/` wraps the generated ConnectRPC client for `buf.build/brevlylabs/public` with Worker Cache API edge caching; pages read via it (or `src/lib/directory/` where merged with external records), never `fetch` directly. Brevly's numeric public IDs are the URLs (`/events/{id}`, `/clubs/{id}`).
2. **Editorial & external directory data (Obsidian Vault)**: Writers add markdown (Journal, Learn) or JSON (`rbelby/data/authors.json`, `rbelby/data/external-clubs.json`, `rbelby/data/external-events.json`, flat per-locale site config in `rbelby/site/` per [ADR-0004](adr/0004-flat-per-locale-site-config.md) and [ADR-0005](adr/0005-external-directory-supplement-and-rpc-cache.md)) to `rbelby/`. `src/content.config.ts` maps it to collections validated with `zod` at build time.
3. **Rendering**: Astro on Cloudflare Workers (`@astrojs/cloudflare`); editorial routes are prerendered, live detail routes render on request, live list blocks are server islands. State is URL-driven and server-rendered.

## III. Tech Stack

- **Routing & Rendering**: Astro 7.x on Cloudflare Workers (`@astrojs/cloudflare`), file-based routing via `src/pages/`.
- **Live Data**: Brevly public read API (ConnectRPC, `brevly.public.v1`).
- **Styling**: Tailwind CSS 4 (via Vite plugin).
- **Interactivity**: Vanilla JavaScript.
- **Content Management**: Brevly for event data; Markdown/JSON in Obsidian Vault (`rbelby/`) for editorial content.
- **Translation**: in-repo files (`src/i18n/locales/*.json`, `rbelby/site/{ru,be,en}/`, `rbelby/learn/{be,en}/`).
- **Package Manager**: npm (Node.js 22, `.node-version`).
- **Checks**: `npm run check` (Prettier + `astro check`), Vitest for the API client.
- **Changelog & Versioning**: Changesets (`@changesets/cli`) using semantic PR descriptions over conventional commits (ADR-0001).

## IV. Debt & Future Considerations

- **Brevly API gaps**: Live per-entity blocks and fields Brevly doesn't expose yet stay hidden (or show an explicit `Soon` placeholder on shared directory cards) until upstream adds them (see Brevly spec 0095 and `docs/specs/README.md`), while regional and completed-season overview statistics may read curated values from `rbelby/site/` per [ADR-0006](adr/0006-curated-regional-season-stats.md) until tracked endpoints ship (`0031-01`).
- **Testing**: Only the Brevly API client is unit-tested; pages are verified by `astro check` and the build.

## V. Governance

- **Architecture Decision Records (ADRs)**: All major architectural decisions must be documented in `docs/adr/`. Once an ADR becomes active, this constitution is updated to reflect the new state.
- **Amendment Procedure**: Changes to these principles require agreement from core maintainers and updating this constitution document based on an approved ADR.
- **Compliance Review**: Every pull request must be reviewed to ensure UI adheres strictly to Astro, vanilla JS and Tailwind constraints. No React code should be approved.
