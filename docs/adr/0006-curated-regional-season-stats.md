---
type: ADR
id: '0006'
title: 'Allow curated regional season statistics in site config while Brevly lacks full national coverage'
status: active
date: 2026-12-04
---

## Context

Under [ADR-0003](./0003-live-data-from-brevly.md) and [ADR-0005](./0005-external-directory-supplement-and-rpc-cache.md), Brevly (`brevly.public.v1`) only hosts clubs that have onboarded onto Brevly, while non-Brevly Belarusian ACP clubs and rides live in `rbelby/data/external-clubs.json` and `rbelby/data/external-events.json`. Meanwhile, the public design (`design/rbelby.pen`) includes national regional and completed-season overview blocks—specifically Home `Why People Ride` Proof (`2026` finish totals and distance spread) and `/clubs` `PageHeader` rider totals plus `ClubsInNumbers` season kilometres bars and milestone tiles—whose upstream aggregate endpoints do not yet exist in `brevly.public.v1` (tracked in Brevly spec `0095` and ticket `0031-01`).

Strict application of "hide any block whose Brevly field is missing" would leave national overview sections blank even though historical `2026` national figures spanning Brevly and External Clubs are known to regional editors and belong in regional Site Config (`rbelby/site/`).

## Decision

**Curated regional and completed-season summary statistics stored in per-locale Site Config (`rbelby/site/{ru,be,en}/`) are allowed on regional overview sections and may render independently of live Brevly RPC availability, while live per-entity gaps must never be fabricated from Site Config.**

1. **Curated regional/seasonal summary Site Config (`ADR-0004`):** Completed-season and national aggregate blocks (`rbelby/site/*/why-people-ride.json` and `rbelby/site/*/clubs-in-numbers.json`, including `ridersCount` and `citiesCountFallback`) are valid flat per-locale Site Config validated by Zod in `src/content.config.ts`.
2. **Truthful per-entity gaps:** Individual clubs, events, results, and riders from Brevly never fill missing fields (`ridersCount`, `seasonKm`, `city` beyond External Club ACP backfill) from static Site Config prose. Missing detail-page blocks stay hidden, and shared directory cards (`ClubCard` `Riders` and `KM in {year}`) display an explicit localized `Soon` placeholder pill when `brevly.public.v1` omits those metrics.
3. **Migration path:** Ticket `0031-01` tracks replacing curated regional/seasonal counters in `rbelby/site/` with live `brevly.public.v1` aggregates once Brevly spec `0095` ships and all active clubs participate.

## Options considered

- **Curated Site Config in `rbelby/site/` until Brevly spec `0095` lands** (chosen): matches the approved design across Home and `/clubs`, keeps aggregate figures clearly scoped to curated regional Site Config under `ADR-0004`, and preserves truthful `Soon` or hidden states on per-entity Brevly records.
- **Hide all national stats blocks until full Brevly migration:** obeys strict live-only projection, but strips multi-club 2026 season proof and club comparison context while external clubs remain off-platform.
- **Compute totals solely from live Brevly API responses:** under-reports Belarusian randonneuring numbers because External Club finishes and historical pre-onboarding totals are absent from Brevly.

## Consequences

- `WhyPeopleRide` / `SeasonStats` and `/clubs` (`ClubsDirectoryIsland` `ridersCount` + `ClubsInNumbers`) remain intentionally rendered from `rbelby/site/` in all locales even if Brevly is unreachable or incomplete.
- Regional editors update annual summary JSON in `rbelby/site/{ru,be,en}/` after season close until automated regional endpoints replace them under `0031-01`.
- Code and AI reviews must distinguish curated regional Site Config overview blocks (allowed by ADR-0006) from per-entity live fields (strictly sourced from `src/lib/brevly/` or `src/lib/directory/`).
