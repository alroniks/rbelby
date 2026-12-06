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
2. **Persistence split:** Live onboarded Brevly entities (regions, clubs, events, tracks, startlists, results, riders) continue coming live from Brevly's public read API via `src/lib/brevly/` per [ADR-0003](./0003-live-data-from-brevly.md). Dynamic CMS collections managed in EmDash (`external_clubs` and `external_events` per Spec `0044`, plus retained `posts`/`pages`/`category`/`tag` for future Journal Spec `0027` and potential Learn migration, with unused WordPress nav items hidden and `toolbar: false` in `astro.config.mjs`) live in Cloudflare D1 (`DB`) and R2 (`MEDIA`), while Learn guides (`rbelby/learn/`) and flat per-locale Site Config (`rbelby/site/`, [ADR-0004](./0004-flat-per-locale-site-config.md), [ADR-0006](./0006-curated-regional-season-stats.md)) remain in Git unless explicitly migrated later.
3. **Runtime & SEO isolation:** `astro.config.mjs` runs in `output: 'server'` mode with explicit `export const prerender = true` on static editorial/dev routes. In local dev and production (`ws-rbelby`, `CLOUDFLARE_ENV !== 'dev'`), Astro enables `react()`, `emdash({ siteUrl, ... })`, and Cloudflare KV-backed Astro sessions (`sessionKVBindingName: 'KV'`, binding `KV`), and `src/worker.ts` re-exports `EmDashWorker` (default), `EmDashRoom`, `EmDashRoomSite`, and `PluginBridge` from `@emdash-cms/cloudflare/worker` with `triggers.crons: []` in `wrangler.jsonc` until scheduled Journal publishing is enabled or the account's 5-cron Free Tier limit is lifted; `global_fetch_strictly_public` is omitted from `compatibility_flags` so D1 Sessions (`session: 'auto', coalesce: true`) can route replica queries without isolate hangs (`emdash#1273`), `sandboxRunner` and `coEditing` remain disabled, `src/layouts/Layout.astro` owns all `<head>` metadata (never rendering `EmDashHead` or EmDash's D1 site title/staging flags), user routes override `/robots.txt`, `/sitemap.xml` (301 to `/sitemap-index.xml`), and `/sitemap-[collection].xml` (404 `noindex`), `src/middleware.ts` enforces `X-Robots-Tag: noindex` across `/_emdash/*`, `/_server-islands/*`, and `/.well-known/oauth-*`, and `/_emdash/` plus `/.well-known` are excluded from sitemaps and legacy redirects. In the preview Worker (`ws-rbelby-dev`, `CLOUDFLARE_ENV=dev`), `astro.config.mjs` omits `react()`, `emdash(...)`, and sets `session: false`, while `wrangler.jsonc` `env.dev` points `"main"` back to `@astrojs/cloudflare/entrypoints/server`, clears `triggers.crons` (`[]`), and attaches no D1, KV, or R2 bindings.
4. **Cloudflare resource naming (`rd-*`):** Workers keep `ws-rbelby` (prod) / `ws-rbelby-dev` (preview) to preserve existing custom domains and CI workflows, while production EmDash storage resources use the `rd-<5-letter-noun>` convention (mirroring Brevly's `br-*` pattern): D1 `DB` (`rd-store`), KV `KV` (`rd-cache`), and R2 `MEDIA` (`rd-media`).

## Options considered

- **EmDash in-Worker on Cloudflare D1 + R2 with mechanical React guard** (chosen): eliminates Git rebuild lag for operational updates and Journal publishing, ships built-in RBAC (`Subscriber`..`Admin`), passkeys, media uploads, and MCP support inside the existing Worker, and keeps public routes free of React via `scripts/check-no-react-ui.mjs`.
- **Git-only Markdown/JSON for all editorial and external directory updates**: preserves zero CMS dependencies, but forces commits and redeploys for routine schedule/result updates and blocks non-Git contributor workflows.
- **External standalone headless CMS**: avoids adding `@astrojs/react` to `package.json`, but adds separate hosting, billing, auth, and cross-origin network latency on every SSR request.

## Consequences

- Editors and future community contributors can manage dynamic collections and media via `/_emdash/admin` and `/_emdash/api/mcp` without code commits or Worker rebuilds in production (`ws-rbelby`) and local dev.
- Preview deployments (`ws-rbelby-dev` / `dev.rbel.by`) stay lightweight without EmDash, React, KV sessions, D1, R2, or Cron Triggers, conserving Cloudflare Workers Free cron slots.
- Public routes continue rendering pure `.astro` HTML with zero React client bundles; any accidental React usage in `src/` fails `npm run check`.
- Production deployments require provisioned Cloudflare D1 (`DB`: `rd-store`), KV (`KV`: `rd-cache`), and R2 (`MEDIA`: `rd-media`) resources for `ws-rbelby` plus safe `emdash migrate` steps in `.github/workflows/deploy-production.yml` before deploying Worker code.
