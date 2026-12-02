# Feature Spec: 0031 - Live Brevly API, Workers Runtime & Deploy

## 1. Context & Specification (The "What")

- **Goal:** Switch the client from spec [0018](./0018-brevly-client-sample-data.done.md) to Brevly's live public API and run the site on Cloudflare Workers with on-demand pages and server islands ([ADR-0003](../../adr/0003-live-data-from-brevly.md)).
- **User Flow:** _Visitor:_ gets a fast static shell; live parts arrive from Brevly. _Operator:_ merges to `main` → the dev preview updates on test data; publishes a GitHub release → production deploys.
- **Affected Areas:** `astro.config.mjs`, `wrangler.jsonc`, `src/lib/brevly/`, `scripts/`, `.github/workflows/`, `package.json`, `README.md`.

## 2. Technical Plan (The "How" for this specific feature)

- **Smoke test first:** `scripts/brevly-smoke.mjs <api-url>` calls each RPC for region `by` and prints status + item counts. Run against `dev.brevly.app` and `brevly.app` before switching.
- **Transport:** `@connectrpc/connect` + `@connectrpc/connect-web` (Connect protocol, `useHttpGet: true`) behind the 0018 interface; pages don't change. Brevly's REST `/api/v1/*` + OpenAPI (Brevly spec 0097) is for other sites; rbelby doesn't use it.
- **Config:** `BREVLY_API_URL` — production `https://brevly.app/api`, dev preview `https://dev.brevly.app/api`, local default production (override in `.env`; `BREVLY_FIXTURES=1` still wins in `npm run dev`).
- **Adapter:** `@astrojs/cloudflare`; pages are prerendered by default, live routes opt out (`export const prerender = false`) and live list blocks use `server:defer` with a fallback slot. No custom caching: Brevly sends `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=600`. Remove `@astrojs/node`.
- **Deploy — one `wrangler.jsonc`, two Worker environments** (`workers_dev: false`, `preview_urls: false`):
  - **Push to `main`:** `CLOUDFLARE_ENV=dev npm run build` + `CLOUDFLARE_ENV=dev wrangler deploy --var BREVLY_API_URL:https://dev.brevly.app/api` (`env.dev` → `ws-rbelby-dev`) → `https://dev.rbel.by`. A `workflow_dispatch` input can deploy `dev.rbel.by` against the production API instead.
  - **Published release:** `wrangler deploy` with the production `BREVLY_API_URL` (`ws-rbelby`) → `https://rbel.by`. Replaces the Pages deploy hook; the Pages project is retired once `rbel.by` points at the Worker.
  - **Access:** `dev.rbel.by` is closed with Cloudflare Access (operator, in the dashboard); `rbel.by` stays public.
- **404 live island:** the 404 page gets its next-starts island (`ListEvents`) here; hero only when Brevly is unavailable.

## 3. Execution Tasks (The "Checklist")

### Phase 1: API check

- [x] `scripts/brevly-smoke.mjs`; run against dev and prod; note what each RPC returns below.

### Phase 2: Runtime & deploy

- [x] Add `@astrojs/cloudflare` and `wrangler.jsonc` (`env.dev` for `dev.rbel.by`); keep pages prerendered; remove `@astrojs/node`.
- [x] Workflow: `main` → `env.dev` (`dev.rbel.by`) on the dev API; release → `wrangler deploy` (`rbel.by`) on the production API; `workflow_dispatch` to preview on production.
- [x] Document secrets, Access on `dev.rbel.by` and the DNS switch in `README.md`.

### Phase 3: Live data

- [x] Connect transport in `src/lib/brevly/` from `BREVLY_API_URL`; tests with a mocked transport.
- [x] 404 next-starts island.
- [x] `npm run check`, `npm run tests`, `npm run build` pass.

## 4. Drafts & Notes (Living Document)

- Blocked by: 0018; Brevly's live public API being ready.
- **2026-12-02:** `node scripts/brevly-smoke.mjs` verified all 10 `PublicService` RPCs on both environments:
  - `https://dev.brevly.app/api`: `GetRegion` (`by`, season `2027`, `clubs=3`, `upcoming=1`), `ListEvents` (`count=1`, `firstId=4395835274412`), `GetEvent` (`Minsk B200 First`, `tracks=1`), `ListEventStartlist` (`groups=0`), `ListClubs` (`count=3`, `firstId=8258822582359`), `GetClub` (`Endurance Cycling Club`, `upcoming=1`, `past=0`), `ListEventResults` (`published=false`, `entries=0`), `GetRideResult`/`GetRegionalRider` (`NOT_FOUND` on probe ID `1`), `GetRegionShowcase` (`featuredEvents=0`, `featuredClubs=0`).
  - `https://brevly.app/api`: `GetRegion` (`by`, season `2027`, `clubs=1`, `upcoming=1`), `ListEvents` (`count=1`, `firstId=4695977307963`), `GetEvent` (`SUper fest`, `tracks=1`), `ListEventStartlist` (`groups=0`), `ListClubs` (`count=1`, `firstId=8762691496641`), `GetClub` (`Randonneurs Belarus`, `upcoming=1`, `past=0`), `ListEventResults` (`published=false`, `entries=0`), `GetRideResult`/`GetRegionalRider` (`NOT_FOUND` on probe ID `1`), `GetRegionShowcase` (`featuredEvents=0`, `featuredClubs=0`).
- **2026-11-21:** split from 0018 so the redesign isn't blocked on the API.
- **2026-10-28:** Brevly can't use preview URLs (separate dev/prd databases → separate Workers); rbelby has no storage, so one Worker with a preview alias is enough.
