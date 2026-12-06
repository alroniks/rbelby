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

1. **External directory supplement (refining ADR-0003 §1 & §4 and ADR-0007):** Non-Brevly Belarusian ACP clubs (`external_clubs`) and calendar entries (`external_events`) live in EmDash CMS on Cloudflare D1 (`rd-store`) under canonical `locale: 'ru'` (with optional `name_en` for `/en/*`, synced from the community Google Spreadsheet via `npm run sync:external`), validated defensively with Zod in `src/lib/directory/` and merged asynchronously with live Brevly responses (gracefully returning `[]` when `CLOUDFLARE_ENV=dev` omits EmDash/D1). Brevly stays strictly limited to clubs that onboarded onto Brevly.
2. **No internal stub pages or "External" badges:** External clubs and events carry **no platform badge** (so visitors see one unified national calendar without confusing internal terminology) and never generate `/clubs/[id]` or `/events/[id]` routes on `rbel.by`. Cards and rows open optional external URLs (`externalUrl`, `announcementUrl`, `resultsUrl`) in a new tab (`target="_blank" rel="noopener noreferrer"`, marked with an `arrow-up-right` icon), or render as static non-clickable elements when no link exists yet—with scheduled active/upcoming external events displaying a warning `No announcement` status chip on rows, cards, fest tiles, and calendar day popovers until an announcement or protocol link is added.
3. **Neutral ACP ordering, Brevly label & deduplication:** All clubs sort strictly by ascending 6-digit ACP club code (`520xxx`) with an `ACP 520xxx` pill; **only clubs managed on Brevly** display the `ON BREVLY` pill (`circle-check` + `ON BREVLY`), with zero ranking bias. If Brevly returns a club whose `code` matches an `external_clubs` entry, Brevly wins automatically on `/clubs`, and `listDirectoryEvents()` suppresses `external_events` copies matching a Brevly ride by `(clubAcpCode, dateStart, type)` and ride distance (disambiguating same-day same-distance club rides by title and start place).
4. **Multi-layer RPC Cache API + in-memory calendar filtering (refining ADR-0003 §2 & §7):** `src/lib/brevly/client.ts` caches `200 OK` GET ConnectRPC responses in a bounded isolate-local in-memory L1 cache backed by Cloudflare Workers' Cache API (`caches.open('brevly-rpc-v1')` on `https://rbel.by/__brevly_rpc_cache`): **1 hour** fresh (+ **24 hours** stale-if-error) for `GetRegion`, `ListClubs`, and `GetClub`, **15 minutes** fresh (+ **24 hours** stale-if-error) for `ListEvents`, and **2 minutes** fresh (+ **1 hour** stale-if-error) for detail, startlist, and result RPCs. `/calendar` fetches the full season `ListEvents` once and applies URL filters in memory alongside external events. Caching lives strictly at the Brevly RPC layer so EmDash updates in D1 take effect immediately without Worker rebuilds. On a cold cache miss when Brevly is unreachable, list views show `DataNotice` at the top and still render external entries below.

## Options considered

- **EmDash D1 collections + Worker RPC Cache API (upgraded from initial flat JSON)** (chosen): honors the country representative's Brevly boundary, requires zero Brevly backend/proto changes, keeps live schedule/protocol updates editable in `/_emdash/admin` or synced via `npm run sync:external`, and eliminates redundant cross-zone RPC latency while serving stale-on-error during upstream hiccups.
- **Store unmanaged "listed-only" clubs and events in Brevly**: creates a single upstream source of truth without redeploys, but violates the country representative's boundary for Brevly and requires upstream proto, database, and steward UI changes first.
- **Keep static Git JSON files (`external-*.json`)**: simpler version diffing, but forced local edits, PRs, and Worker rebuilds for every routine announcement or result link.

## Consequences

- `rbel.by` serves the complete Belarusian ACP calendar and club directory across `/`, `/calendar`, `/clubs`, and `404` without stub pages or SEO bloat.
- Until Brevly exposes `PublicClubSummary.code` on `ListClubs` (logged under Brevly spec `0095`), `src/lib/directory/` hydrates Brevly clubs' ACP codes via cached `getClub({ id })` calls.
- Manually maintained counts (`eventsCount`, `nextStartDate`) for external clubs are derived automatically from published `external_events` entries; full multi-club distance/rider/finisher totals remain out of scope until curated or exposed by Brevly.
- Re-evaluate once all Belarusian ACP clubs onboard onto Brevly; the temporary `external_clubs` and `external_events` collections can then be retired cleanly without affecting Journal or Learn content.
