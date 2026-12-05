---
type: ADR
id: '0005'
title: 'Supplement live Brevly directory with external ACP clubs/events and cache GET RPCs at the Worker edge'
status: active
date: 2026-12-03
---

## Context

Two operational realities emerged after switching `rbel.by` to live Brevly data under [ADR-0003](./0003-live-data-from-brevly.md):

1. **Incomplete national coverage in Brevly:** Not every Belarusian ACP club uses Brevly yet, and the national ACP representative asked that Brevly only contain clubs that actively run their events on Brevly. Under ADR-0003 §4 (_"if Brevly publishes one event, the site shows one event"_), `rbel.by` showed only Brevly-hosted clubs and rides, forcing Belarusian riders back to the community Google Spreadsheet to plan a full season or Super Randonneur series.
2. **Cross-zone Worker subrequests and per-filter fetches:** `rbel.by` and `brevly.app` live on separate Cloudflare zones, and Cloudflare CDN does not cache cross-zone `application/json` `fetch()` subrequests by default. Every page or `server:defer` island request on `rbel.by` therefore hit `brevly.app` live, and each `/calendar` filter combination triggered a distinct `ListEvents` RPC even though the whole regional season is small (~15 KB).

## Decision

**`rbel.by` caches Brevly GET RPC responses at the Cloudflare Worker edge and merges Brevly's live directory with a small, plain-data supplement for Belarusian ACP clubs and events organized outside Brevly, without creating internal detail pages for external entries.**

1. **External directory supplement (refining ADR-0003 §1 & §4):** `rbelby/data/external-clubs.json` and `rbelby/data/external-events.json` hold non-Brevly Belarusian ACP clubs and calendar entries as unlocalized plain-data JSON, validated with Zod in `src/content.config.ts` and merged with live Brevly responses in `src/lib/directory/`. Brevly stays strictly limited to clubs that onboarded onto Brevly.
2. **No internal stub pages or "External" badges:** External clubs and events carry **no platform badge** (so visitors see one unified national calendar without confusing internal terminology) and never generate `/clubs/[id]` or `/events/[id]` routes on `rbel.by`. Cards and rows open optional external URLs (`externalUrl`, `announcementUrl`, `resultsUrl`) in a new tab (`target="_blank" rel="noopener noreferrer"`, marked with an `arrow-up-right` icon), or render as static non-clickable elements when no link exists yet—with scheduled active/upcoming external events displaying a warning `No announcement` status chip on rows, cards, fest tiles, and calendar day popovers until an announcement or protocol link is added.
3. **Neutral ACP ordering, Brevly label & deduplication:** All clubs sort strictly by ascending 6-digit ACP club code (`520xxx`) with an `ACP 520xxx` pill; **only clubs managed on Brevly** display the `ON BREVLY` pill (`circle-check` + `ON BREVLY`), with zero ranking bias. If Brevly returns a club whose `code` matches an `external-clubs.json` entry, Brevly wins automatically; `external-events.json` records stay visible until deleted.
4. **Worker Cache API + in-memory calendar filtering (refining ADR-0003 §2 & §7):** `src/lib/brevly/client.ts` caches `200 OK` GET ConnectRPC responses in Cloudflare Workers' Cache API (`caches.open('brevly-rpc-v1')`): **15 minutes** fresh (+ **24 hours** stale-if-error) for `GetRegion`, `ListClubs`, and `ListEvents`, and **2 minutes** fresh (+ **1 hour** stale-if-error) for detail, startlist, and result RPCs. `/calendar` fetches the full season `ListEvents` once and applies URL filters in memory alongside external events. Caching lives strictly at the Brevly RPC layer so repo deploys updating `external-*.json` take effect immediately. On a cold cache miss when Brevly is unreachable, list views show `DataNotice` at the top and still render external entries below.

## Options considered

- **Repo-curated JSON supplement + Worker RPC Cache API** (chosen): honors the country representative's Brevly boundary, requires zero Brevly backend/proto changes, keeps external maintenance to one lightweight seasonal JSON import, and eliminates redundant cross-zone RPC latency while serving stale-on-error during upstream hiccups.
- **Store unmanaged "listed-only" clubs and events in Brevly**: creates a single upstream source of truth without redeploys, but violates the country representative's boundary for Brevly and requires upstream proto, database, and steward UI changes first.
- **Cache rendered HTML islands at the Worker edge**: reduces upstream calls too, but delays visibility of repo updates to `external-clubs.json` / `external-events.json` and couples filter URLs to cache fragmentation.

## Consequences

- `rbel.by` serves the complete Belarusian ACP calendar and club directory across `/`, `/calendar`, `/clubs`, and `404` without stub pages or SEO bloat.
- Until Brevly exposes `PublicClubSummary.code` on `ListClubs` (logged under Brevly spec `0095`), `src/lib/directory/` hydrates Brevly clubs' ACP codes via cached `getClub({ id })` calls.
- Manually maintained counts (`eventsCount`, `nextStartDate`) for external clubs are derived automatically from `external-events.json`; full multi-club distance/rider/finisher totals remain out of scope until curated or exposed by Brevly.
- Re-evaluate if Brevly later adds first-class regional external calendar records approved by the national ACP representative; migrating the two flat JSON files would be straightforward.
