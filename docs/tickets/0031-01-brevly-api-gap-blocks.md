---
id: 0031-01
spec: 0031
title: Re-enable UI blocks and fields gated on Brevly public API additions
status: draft
depends_on: []
scope:
  - src/lib/brevly/**
  - src/components/calendar/**
  - src/components/event/**
  - src/components/club/**
  - src/components/home/**
  - src/components/results/**
  - src/components/rider/**
---

# 0031-01: Re-enable UI blocks and fields gated on Brevly public API additions

## Goal

UI blocks and fields intentionally hidden across Specs `0021`–`0024` due to upstream API gaps are wired and visible once `brevly.public.v1` additions (Brevly specs `0095`, `0074`, `0024`) ship.

## Read first

- `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `Calendar` (`yqjPc`), `Event` screens (`yQgVV`, `SW5lq`, `a6hFPV`), `Clubs` (`Pm4EK`), `Club` (`i9VnI`), and `Home` (`xZTq6`).
- `docs/specs/0021-calendar.md`, `docs/specs/0022-event-page.md`, `docs/specs/0023-clubs.md`, `docs/specs/0024-home-page.md`, and `docs/specs/0031-live-api-runtime-deploy.md`.
- `src/lib/brevly/` client wrapper, fixtures, and `@buf/brevlylabs_public.bufbuild_es` schema types.

## Do

1. Bump `@buf/brevlylabs_public.bufbuild_es` and update `src/lib/brevly/` methods, fixtures, and Vitest tests for the newly published `brevly.public.v1` fields and RPCs.
2. Re-enable the deferred UI blocks and fields grouped by page:
   - **Calendar (`0021`)**:
     - [ ] Text query `?q=` parameter mapped to `ListEvents`.
     - [ ] `WHERE` location proximity filter (`Within 150 km of ...` once start coordinates ship).
     - [ ] `PBP qualifiers` filter chip (if exposed as a structured field on `PublicEvent`).
     - [ ] `"Subscribe to calendar"` Brevly-native iCal feed URL (merged Brevly + External `.ics` feed at `/calendar.ics` shipped in Spec `0038`).
     - [ ] PDF schedule export.
   - **Event (`0022`)**:
     - [ ] Pre-ride Flèche team rosters on `PublicEvent` / `ListEventStartlist`.
     - [ ] `started` / `onCourse` / `dnf` / `otl` counts on `PublicEventResultsSummary` (`JfXQ1` / `SW5lq`), using canonical `DNF` and `OTL` statuses.
     - [ ] Track time limit display.
     - [ ] Route map embed.
   - **Clubs (`0023` / `0037`)**:
     - [ ] `/clubs` `PageHeader` right-hand stats (`RIDERS`, `EVENTS`, `CITIES`) — currently hybrid in Spec `0037` (`EVENTS` and `CITIES` live, `RIDERS` & city fallback from `clubs-in-numbers.json`); wire `RIDERS` and live club cities from `brevly.public.v1` once Brevly `0095` ships.
     - [ ] `/clubs` search and city filter — UI & client/SSR toolbar shipped in Spec `0037` using external ACP `city` backfill; switch `city` source to `brevly.public.v1` once Brevly `0095` ships.
     - [ ] `Club / Card` city, members, and km metadata — 3-column stats (`EVENTS`, `RIDERS`, `KM`) shipped in Spec `0037` with `Soon` pills when Brevly omits `ridersCount`/`seasonKm`; wire live Brevly fields once Brevly `0095` ships.
     - [ ] `Clubs / In Numbers` km chart and milestone tiles — `avo44` UI shipped in Spec `0037` backed by static `clubs-in-numbers.json`; switch to live `brevly.public.v1` stats once Brevly `0095` ships.
     - [ ] `/clubs/[id]` `Club Stats` bar (`SEASON DISTANCE`, `MEMBERS`, `FINISHES`), club logo, `Story` description, `Riding Together`, `Season Kilometres`, `Recent Finishes`, and email/Telegram contact rows — `Club Stats` bar (`HWxRs`), `Riding Together` (`Q577HI`), and `Season Kilometres` (`SVtdZ`) UI shells shipped in Spec `0039` with live `Next start`, `Events`, and published `Finishes` plus `Soon` placeholders for `SEASON DISTANCE`, `MEMBERS`, milestone counts, and member km bars awaiting Brevly `0095`.
   - **Home (`0024`)**:
     - [ ] `Season highlights` (`Event / Card` carousel via `getRegionShowcase`, Brevly `0074`, keeping automatic list fallback).
     - [ ] Non-count `Season Stats` (`KM ridden` in compact `K` notation per `yNNlS` `SOS4L`, e.g. `412K`, plus `finishes` and `riders`).
     - [ ] Live hero season counts.
     - [ ] Club tile `city` and `riders` metadata.
   - **Results & Riders (`0026`)**:
     - [ ] `Finish closes` clock and per-rider cutoff sublabels on `/events/[id]/results` (`DIxzb`), plus `Time in hand` / official limit on `/results/[id]` (`ahEfY`), gated on track finish-clock cutoff time limit in Brevly `0095`.
     - [ ] Rider bib / start numbers (`#031`) on `PublicResultEntry`.
     - [ ] `What this ride meant` career milestones card (`iWIAL`) on `/results/[id]`.
     - [ ] Explicit private-profile flag on `GetRegionalRider` / `PublicRegionalRider` (Brevly `0067`) wired to `src/components/rider/PrivateRiderState.astro` (`WNHbA`), plus rider DNF attempts, `NEXT RIDE`, and `Next award` progress when exposed.

## Don't

- Don't synthesize missing numbers, hardcode club/region stats in components, or hand-build `brevly.app` URLs; omit optional blocks when upstream fields are empty and show `Data Notice` when Brevly is unavailable.

## Acceptance

- [ ] Updated `src/lib/brevly/` client and fixtures cover all newly wired fields and `npm run tests` passes.
- [ ] All re-enabled blocks across Calendar, Event, Clubs, and Home match `design/rbelby.pen` in light and dark mode using semantic tokens only.
- [ ] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.

## Notes

- Spec `0031` live transport is merged and deployed; this ticket stays blocked upstream on Brevly specs `0095`, `0074`, and `0024`.
- `Weekends only` and `Registration open` chips on Calendar are computable from existing `PublicEvent` fields and moved to `0021-01`.
- When signed-in session UI lands (Decision 07), align `Nav · Signed in` (`GBR5A`) `Account` control to `36px` (`h-9`) matching `SldPJ` Sign In and `Next Ride Banner` (`DXOI1` `dDzj0`) countdown to optical vertical centering (`heading-nudge`).
- Split this draft umbrella into per-page `status: ready` tickets if upstream Brevly additions ship incrementally.
