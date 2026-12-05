# Randonneurs Belarus (rbelby) - AI Agent Instructions

Instructions for every AI coding agent (Codex, Gemini CLI, Claude Code, …). When you are working in this repository, you must adhere strictly to the following architectural guidelines, workflow rules, and formatting standards.

## 🏗️ Core Architecture (Strict Compliance Required)

You must treat `docs/CONSTITUTION.md` as the ultimate source of truth for all architectural decisions. Here are the most critical points:

1. **NO REACT IN `src/` OR PUBLIC UI (`.tsx` or `.jsx`)**: Do not create `.tsx`/`.jsx` files or import `react`, `react-dom`, or `@astrojs/react` anywhere in `src/` (enforced by `scripts/check-no-react-ui.mjs`). The project uses **Astro** (`.astro`) components exclusively for public UI layout. Per [ADR-0007](docs/adr/0007-emdash-cms-editorial-persistence.md), `@astrojs/react`, `react`, and `react-dom` are permitted **exclusively** in `package.json` and `astro.config.mjs` as peer dependencies required by EmDash's `/_emdash/admin` SPA.
2. **Vanilla JS**: Client-side interactivity MUST be handled via vanilla JavaScript. Do not install frontend frameworks for public pages.
3. **Tailwind CSS 4**: Use utility classes. Avoid global CSS where possible.
4. **Content as Data**: Do not hardcode content into components. Live events, Brevly-managed clubs, results, and riders come from Brevly's public API through `src/lib/brevly/` ([ADR-0003](docs/adr/0003-live-data-from-brevly.md)), supplemented by non-Brevly Belarusian ACP clubs (`external_clubs`) and rides (`external_events`) stored in EmDash CMS on D1 (`rd-store`) and read through `src/lib/directory/` ([ADR-0005](docs/adr/0005-external-directory-supplement-and-rpc-cache.md)). Dynamic CMS collections managed in EmDash (`/_emdash/admin`, `/_emdash/api/mcp`) run in local development and production (`ws-rbelby`), backed by Cloudflare D1 (`DB`: `rd-store`) and R2 (`MEDIA`: `rd-media`), with Astro sessions stored in KV (`KV`: `rd-cache`) per [ADR-0007](docs/adr/0007-emdash-cms-editorial-persistence.md) (disabled on `ws-rbelby-dev` when `CLOUDFLARE_ENV=dev`, with `emdash`/`emdash/runtime` stubbed at build time via `astro.config.mjs`), while Learn pages, authors, and per-locale site config—including curated regional/seasonal summary statistics ([ADR-0004](docs/adr/0004-flat-per-locale-site-config.md), [ADR-0006](docs/adr/0006-curated-regional-season-stats.md))—live in `rbelby/` and are read via `src/content.config.ts`.
5. **Server Output & Explicit Prerendering**: Astro runs with `output: 'server'` on Cloudflare Workers (`ws-rbelby` via `src/worker.ts` with `sessionKVBindingName: 'KV'`; `ws-rbelby-dev` via `@astrojs/cloudflare/entrypoints/server` with `session: false` and no EmDash/D1/KV/R2/Cron bindings); static editorial/dev routes (`export const prerender = true`) prerender at build time, live detail pages render on demand, and live list blocks are `server:defer` islands. Keep client-side JavaScript to a minimum.

## 🔄 Development Workflow

Specs and tickets live in files, not GitHub Issues. Full process: [`docs/agents/workflow.md`](docs/agents/workflow.md).

1. **No Automatic Commits**: Do not automatically stage or commit your changes unless explicitly requested by the user. Let the user review and commit.
2. **English Only**: All specifications, code comments, issues, commit messages, and Markdown documentation must be written in **English**.
3. **No Conventional Commits**: Do NOT use conventional commits (e.g., `feat:`, `fix:`, `chore:`). Write plain, descriptive commit messages, PR titles, and changesets that focus on the "what" and "why" in standard English.
4. **Specs First**: New features begin with a spec in `docs/specs/` from `docs/specs/_template.md`, indexed in `docs/specs/README.md`.
5. **Tickets**: Multi-PR specs are split into `docs/tickets/NNNN-TT-*.md`; a ticket's PR deletes its own ticket file.
6. **Design Alignment**: Whenever working on UI features or specs, you MUST inspect the design in `design/rbelby.pen`, frame `rbel.by · Public Site` (using the `pencil` MCP server tools) to understand the intended layout, spacing, and styling. If the `pencil` MCP server is not running or unavailable, stop and warn the operator immediately rather than reading the raw `.pen` JSON directly. Compare the spec requirements and the codebase against the design. If you discover inconsistencies, **DO NOT update the `.pen` file**. Alert the operator immediately to decide whether to adjust the design or adjust the code to strictly follow the design.
7. **Iterative Execution**: Do not try to implement massive changes at once. If asked to implement a feature, first review the codebase, plan your strategy, and confirm the architecture with the operator before writing files (use your plan mode if you have one).

## 🛠️ Commands and formatting

After completing changes to the source code, always run the following command to format the codebase:

```bash
npm run format
```

When building or testing locally:

- Use `npm run check` (Prettier + token guard + no-React-in-`src/` guard + `astro check`) and `npm run tests` (unit tests).
- Use `npm run build` to verify the production build succeeds without errors.
- Use `npm run dev` to test changes locally.

## 🗺️ Navigation Guide

- `src/lib/brevly/`: The only client for Brevly's public read API (events, clubs, results, riders).
- `src/lib/directory/`: Merges live Brevly clubs and events with EmDash `external_clubs` / `external_events` entries (`status: 'published', locale: 'ru'`) stored in D1 (`rd-store`).
- `.emdash/seed.json` & `scripts/sync-external-directory.mjs`: Schema/seed definition and Google Sheet/CSV synchronization CLI (`npm run sync:external`) for EmDash external clubs and events.
- `rbelby/`: Repository content directory with editorial Markdown and JSON (Learn pages, authors, flat per-locale site config in `rbelby/site/`).
- `src/content.config.ts`: Defines how Astro loads content from `rbelby/`.
- `DESIGN.md`: Semantic colour, typography, radius, and interaction tokens (raw `rb-*` palette tokens are forbidden outside `src/styles/global.css`).
- `GLOSSARY.md`: Canonical domain vocabulary for the project.
- `docs/CONSTITUTION.md`: The mandatory ruleset and architecture truth.
- `docs/agents/issue-tracker.md`: File-based spec/ticket tracker and uncommitted diff rules for review/implementation skills.
- `CLAUDE.md`, `.gemini/settings.json`: pointers to this file for tools that don't read `AGENTS.md` by default.
- `CONTRIBUTING.md`: How to plan, execute tasks, and submit PRs.
- `docs/specs/README.md`: Milestones and the spec index.
- `docs/specs/`: Active specs; `docs/specs/done/` completed ones.
- `docs/tickets/`: Open tickets (the wall).
- `src/components/`: Reusable `.astro` UI elements.
- `src/layouts/`: Base HTML shells and page layouts.
- `src/pages/`: Astro file-based routing.
- `src/worker.ts`: Cloudflare Worker entry wrapping `@emdash-cms/cloudflare/worker`.
