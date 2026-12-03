---
id: 0032-01
spec: 0032
title: Add Worker RPC cache, external data collections, and directory merger
status: ready
depends_on: []
scope:
  - src/lib/brevly/**
  - src/lib/directory/**
  - src/content.config.ts
  - rbelby/data/external-clubs.json
  - rbelby/data/external-events.json
---

# 0032-01: Add Worker RPC cache, external data collections, and directory merger

## Goal

Brevly GET ConnectRPC responses are cached at the Cloudflare Worker edge with stale-if-error resilience, and a typed `src/lib/directory/` layer merges live Brevly clubs/events with Zod-validated `rbelby/data/external-clubs.json` and `rbelby/data/external-events.json` records.

## Read first

- `docs/adr/0005-external-directory-supplement-and-rpc-cache.md`
- `docs/specs/0032-external-calendar-clubs-and-rpc-cache.md`
- `src/lib/brevly/client.ts`
- `src/lib/brevly/types.ts`
- `src/lib/brevly/fixture-transport.ts`
- `src/content.config.ts`
- `src/components/common/event-helpers.ts`

## Do

1. **Worker RPC Cache (`src/lib/brevly/`):**
   - Add optional `cache?: CacheStorage` to `BrevlyRuntimeConfig` in `src/lib/brevly/types.ts`.
   - Create `src/lib/brevly/rpc-cache.ts` and wrap GET `runtimeFetch` inside `src/lib/brevly/client.ts` when `config?.cache ?? globalThis.caches` is available (bypass cache when running in-memory fixtures via `BREVLY_FIXTURES=1` in dev).
   - Store entries in `caches.open('brevly-rpc-v1')` keyed by synthetic `https://brevly-rpc-cache.rbel.by/<api-origin>/<method>?<canonical-params>` URLs.
   - Track freshness via `x-brevly-cached-at` metadata header and `Cache-Control: public, max-age=<staleSeconds>`:
     - `GetRegion`, `ListClubs`, `ListEvents`: **900s** (15 min) fresh, **86400s** (24h) stale-if-error.
     - `GetEvent`, `GetClub`, `ListEventStartlist`, `ListEventResults`, `GetRideResult`, `GetRegionalRider`, `GetRegionShowcase`: **120s** (2 min) fresh, **3600s** (1h) stale-if-error.
   - Never cache `not_found` (HTTP 404 / Connect `not_found`) or non-200 error responses; serve stale cached `200 OK` responses only when upstream throws or returns `5xx` / `429` within the stale window.
   - Add unit tests in `src/lib/brevly/client.test.ts` covering fresh cache hit (zero upstream calls), stale-if-error fallback when upstream fails after fresh TTL, cold miss `unavailable` pass-through, and never caching `not_found` or errors.
2. **External Data Collections (`rbelby/data/` + `src/content.config.ts`):**
   - Create `rbelby/data/external-clubs.json` and `rbelby/data/external-events.json` initialized to `[]`.
   - Define strict Zod collections `externalClubs` (`acpCode` `/^\d{6}$/`, `name`, `city?`, `externalUrl?` `http(s)://`) and `externalEvents` (`slug` `/^[a-z0-9-]+$/`, `seasonYear`, `clubAcpCode` `/^\d{6}$/`, `name`, `type` `'brevet' | 'fleche' | 'fest'`, `dateStart` `YYYY-MM-DD`, `dateEnd?` `YYYY-MM-DD`, `distancesKm` non-empty positive numbers, `startPlace?`, `elevationM?`, `status?` `'scheduled' | 'cancelled' | 'postponed'`, `announcementUrl?`, `resultsUrl?`) with uniqueness checks (`acpCode` for clubs, `slug` for events) and export typed getters `getExternalClubs()` and `getExternalEvents()`.
3. **Directory Merger (`src/lib/directory/`):**
   - Define normalized discriminated union types `DirectoryClub` (`source: 'brevly' | 'external'`) and `DirectoryEvent` (`source: 'brevly' | 'external'`).
   - Hydrate `acpCode` on Brevly clubs via parallel cached `getClub({ id, locale })` calls (`PublicClub.code`).
   - Auto-compute `eventsCount` and `nextStartDate` for each external club from `externalEvents`.
   - Merge `[Brevly + external]` clubs, deduplicate by `acpCode` with **Brevly winning automatically**, and sort strictly ascending by `acpCode` (clubs without `acpCode` sort after coded clubs by `name`).
   - Merge `[Brevly + external]` events sorted chronologically by `dateStart` (tie-broken by `name`), implement the in-memory calendar filter helper (`?open=1` matches **only** Brevly open events; `month`, `distance`, `type`, `weekends` match both), implement the 5-step external event state & click priority (`status: undefined` when upcoming/current — no `EXTERNAL` badge), and expose `listDirectoryClubs`, `listDirectoryEvents`, and `getDirectorySeasonStats` with `brevlyAvailable: boolean` plus sample external fixtures when `!isProd && BREVLY_FIXTURES === '1'`.
   - Add unit tests in `src/lib/directory/directory.test.ts` covering all 5 external event priority states, club deduplication, strict `acpCode` sorting, `?open=1` filtering, and cold-outage degradation.
4. Delete this ticket file (`docs/tickets/0032-01-worker-rpc-cache-and-directory-merger.md`) in the PR implementing it.

## Don't

- Do not modify `.astro` components, pages, or `src/i18n/locales/*.json` (that belongs to ticket `0032-02`).
- Do not modify `design/rbelby.pen`.
- Do not add `EXTERNAL` status badges anywhere.

## Acceptance

- [ ] Worker RPC Cache (`src/lib/brevly/rpc-cache.ts` + `client.ts`) passes unit tests for fresh hits, stale-on-error fallback, cold errors, and non-cached `not_found`.
- [ ] `rbelby/data/external-clubs.json` and `rbelby/data/external-events.json` exist (`[]`) and validate in `src/content.config.ts`.
- [ ] `src/lib/directory/` passes Vitest unit tests for ACP code sorting, club deduplication, event merging/filtering, and all 5 external event states.
- [ ] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.

## Notes

- Keep rendered HTML islands uncached so deploys modifying `rbelby/data/external-*.json` update live output immediately.
- Logically pairs with ticket `0032-02`, which wires the UI components and routes once `0032-01` merges on `main`.
