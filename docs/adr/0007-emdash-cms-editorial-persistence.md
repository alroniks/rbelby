---
type: ADR
id: '0007'
title: 'Adopt EmDash CMS on Cloudflare D1 and R2 for dynamic editorial and operational content while keeping public UI 100% Astro'
status: active
date: 2026-12-05
---

## Context

Under [ADR-0003](./0003-live-data-from-brevly.md), [ADR-0004](./0004-flat-per-locale-site-config.md), and [ADR-0005](./0005-external-directory-supplement-and-rpc-cache.md), all editorial content and non-Brevly ACP directory supplements (`rbelby/data/external-clubs.json`, `rbelby/data/external-events.json`) live as Markdown/JSON files in Git. Editing any external event update, cancellation, results link, or future Journal post requires a local edit, commit, pull request, and Worker rebuild.

Meanwhile, [`docs/CONSTITUTION.md`](../CONSTITUTION.md) strictly forbids React (`.tsx`/`.jsx`) and client UI frameworks in `rbelby` so public routes remain lightweight `.astro` HTML and vanilla JS. EmDash CMS (`emdash` + `@emdash-cms/cloudflare`) runs inside the same Astro + Cloudflare Workers monolith using D1 and R2, while its built-in admin SPA at `/_emdash/admin` requires `@astrojs/react`, `react`, and `react-dom` as peer dependencies.

## Decision

**Adopt EmDash CMS (`emdash` + `@emdash-cms/cloudflare`) on Cloudflare D1 and R2 for dynamic editorial and operational content via `/_emdash/admin` and `/_emdash/api/mcp`, while keeping all public routes 100% `.astro` + vanilla JS through a strict repo check.**

1. **Restricted React boundary:** `@astrojs/react`, `react`, and `react-dom` are permitted **exclusively** in `package.json` and `astro.config.mjs` as peer dependencies required by EmDash's `/_emdash/admin` SPA. Writing `.tsx` or `.jsx` files or importing `react`, `react-dom`, or `@astrojs/react` anywhere under `src/` remains strictly forbidden and is enforced by `scripts/check-no-react-ui.mjs` in `npm run check`.
2. **Persistence split:** Live onboarded Brevly entities (regions, clubs, events, tracks, startlists, results, riders) continue coming live from Brevly's public read API via `src/lib/brevly/` per [ADR-0003](./0003-live-data-from-brevly.md). Dynamic CMS collections managed in EmDash (such as future external directory overrides in Spec `0044` and Journal entries in Spec `0027`) live in Cloudflare D1 (`DB`) and R2 (`MEDIA`), while Learn guides (`rbelby/learn/`) and flat per-locale Site Config (`rbelby/site/`, [ADR-0004](./0004-flat-per-locale-site-config.md), [ADR-0006](./0006-curated-regional-season-stats.md)) remain in Git unless explicitly migrated later.
3. **Runtime & SEO isolation:** `astro.config.mjs` runs in `output: 'server'` mode with explicit `export const prerender = true` on static editorial/dev routes and Cloudflare KV-backed Astro sessions (`sessionKVBindingName: 'KV'`, binding `KV`) for EmDash admin auth. `src/worker.ts` re-exports `EmDashWorker` (default), `EmDashRoom`, `EmDashRoomSite`, and `PluginBridge` from `@emdash-cms/cloudflare/worker` with a `* * * * *` Cron Trigger in `wrangler.jsonc`; `global_fetch_strictly_public` is omitted from `compatibility_flags` so D1 Sessions (`session: 'auto', coalesce: true`) can route replica queries without isolate hangs (`emdash#1273`), `sandboxRunner` and `coEditing` remain disabled, and `/_emdash/` plus `/.well-known` are excluded from sitemaps, `/robots.txt`, and legacy redirects.
4. **Cloudflare resource naming (`rd-*`):** Workers keep `ws-rbelby` (prod) / `ws-rbelby-dev` (preview) to preserve existing custom domains and CI workflows, while storage resources use the `rd-<5-letter-noun>` convention (mirroring Brevly's `br-*` pattern): D1 `DB` (`rd-store` / `rd-store-dev`), KV `KV` (`rd-cache` / `rd-cache-dev`), and R2 `MEDIA` (`rd-media` / `rd-media-dev`).

## Options considered

- **EmDash in-Worker on Cloudflare D1 + R2 with mechanical React guard** (chosen): eliminates Git rebuild lag for operational updates and Journal publishing, ships built-in RBAC (`Subscriber`..`Admin`), passkeys, media uploads, and MCP support inside the existing Worker, and keeps public routes free of React via `scripts/check-no-react-ui.mjs`.
- **Git-only Markdown/JSON for all editorial and external directory updates**: preserves zero CMS dependencies, but forces commits and redeploys for routine schedule/result updates and blocks non-Git contributor workflows.
- **External standalone headless CMS**: avoids adding `@astrojs/react` to `package.json`, but adds separate hosting, billing, auth, and cross-origin network latency on every SSR request.

## Consequences

- Editors and future community contributors can manage dynamic collections and media via `/_emdash/admin` and `/_emdash/api/mcp` without code commits or Worker rebuilds.
- Public routes continue rendering pure `.astro` HTML with zero React client bundles; any accidental React usage in `src/` fails `npm run check`.
- Remote deployments require provisioned Cloudflare D1 (`DB`: `rd-store` / `rd-store-dev`), KV (`KV`: `rd-cache` / `rd-cache-dev`), and R2 (`MEDIA`: `rd-media` / `rd-media-dev`) resources across production (`ws-rbelby`) and preview (`ws-rbelby-dev`) plus safe `emdash migrate` steps in CI before deploying Worker code.
