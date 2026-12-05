# Specs & Roadmap

`docs/specs/` is the single source of truth for what's being built on rbel.by. Workflow: [`docs/agents/workflow.md`](../agents/workflow.md). Architecture decisions live in [`docs/adr/`](../adr/README.md).

**Direction (October 2026):** rbel.by is the `by` Region's external Public Home on [Brevly](https://brevly.app) ([ADR-0003](../adr/0003-live-data-from-brevly.md)). Events, clubs, results and riders come live from Brevly's public read API; Learn pages are markdown in `rbelby/`; registration and accounts live on brevly.app. Design: `design/rbelby.pen`, frame `rbel.by · Public Site`.

**Readiness:** **Ready** — can be built once blockers are Done · **Blocked (Brevly)** — waits on a Brevly spec/milestone · **Placeholder** — direction only, grill before building.

---

## M0 · Static site — Mar → Jun 2026 · ✅ Done

**Progress:** 9/9 specs done

| #                                             | Spec                         | Readiness | Depends on |
| --------------------------------------------- | ---------------------------- | --------- | ---------- |
| [0001](./done/0001-architecture.done.md)      | Architecture & data pipeline | Done      | —          |
| [0002](./done/0002-global-layout.done.md)     | Global layout & theming      | Done      | 0001       |
| [0003](./done/0003-i18n-routing.done.md)      | i18n routing                 | Done      | 0001       |
| [0004](./done/0004-core-static-pages.done.md) | Core static pages            | Done      | 0002       |
| [0005](./done/0005-basic-homepage.done.md)    | Basic homepage               | Done      | 0002       |
| [0006](./done/0006-events-directory.done.md)  | Events directory (markdown)  | Done      | 0001       |
| [0007](./done/0007-event-detail.done.md)      | Event detail (markdown)      | Done      | 0006       |
| [0008](./done/0008-routes-directory.done.md)  | Routes directory             | Done      | 0001       |
| [0009](./done/0009-route-detail.done.md)      | Route detail                 | Done      | 0008       |

Specs 0006–0009 are superseded by the live pages below; 0010–0016 of the old plan were dropped in the re-plan (bookmarks, Notion CMS, route versions, DOM filtering) or folded into the specs below.

## M1 · MVP on Brevly — Nov 2026 → Jan 2027 (ready for the 2027 season)

**Progress:** 11/11 specs done

**Goal:** rbel.by shows what Brevly publishes (ECC's 2027 calendar first) in the new design. Launch once ECC's 2027 events are published on Brevly production (Brevly spec 0049); until then, `"previewMode": true` in `rbelby/site/links.json` (`0031-03`) keeps the preview banner visible on both `dev.rbel.by` and `rbel.by`.

**Order (2026-11-21):** design first, API last. Build the theme and Learn pages (0019, 0025), then the live pages on sample data (0018 → 0021–0024), switch to the live API when Brevly's is ready (0031), then remove the old pages (0020). Sample data never reaches production.

| #                                                                 | Spec                                                 | Readiness | Depends on             |
| ----------------------------------------------------------------- | ---------------------------------------------------- | --------- | ---------------------- |
| [0017](./done/0017-workflow-quality.done.md)                      | Workflow & quality baseline                          | Done      | —                      |
| [0019](./done/0019-brand-theme-common-blocks.done.md)             | Brand theme, common blocks & site config             | Done      | 0017                   |
| [0025](./done/0025-learn-pages.done.md)                           | Learn pages (markdown, RU/BE/EN)                     | Done      | 0019                   |
| [0018](./done/0018-brevly-client-sample-data.done.md)             | Brevly client interface & sample data                | Done      | 0017                   |
| [0021](./done/0021-calendar.done.md)                              | Calendar (list)                                      | Done      | 0018, 0019             |
| [0022](./done/0022-event-page.done.md)                            | Event page                                           | Done      | 0018, 0019             |
| [0023](./done/0023-clubs.done.md)                                 | Clubs                                                | Done      | 0018, 0019             |
| [0024](./done/0024-home-page.done.md)                             | Home page                                            | Done      | 0018, 0019             |
| [0031](./done/0031-live-api-runtime-deploy.done.md)               | Live Brevly API, Workers runtime & deploy            | Done      | 0018                   |
| [0020](./done/0020-vault-cleanup-redirects.done.md)               | Vault cleanup & redirects                            | Done      | 0021–0025, 0031        |
| [0032](./done/0032-external-calendar-clubs-and-rpc-cache.done.md) | External national calendar, clubs & Worker RPC cache | Done      | 0021, 0023, 0024, 0031 |

## M2 · After the MVP — 2027

**Progress:** 11/17 specs done

| #                                                           | Spec                                                 | Readiness                  | Depends on             |
| ----------------------------------------------------------- | ---------------------------------------------------- | -------------------------- | ---------------------- |
| [0026](./done/0026-results-riders.done.md)                  | Results & regional rider pages                       | Done                       | 0022                   |
| [0027](./0027-journal.md)                                   | Journal                                              | Placeholder                | 0019, 0028, 0033, 0043 |
| [0028](./done/0028-search.done.md)                          | Site search                                          | Done                       | 0025                   |
| [0029](./0029-calendar-map.md)                              | Calendar map                                         | Blocked (Brevly 0095)      | 0021                   |
| [0030](./0030-public-home-cutover.md)                       | Public Home cut-over                                 | Blocked (Brevly 0058/0047) | 0026                   |
| [0033](./done/0033-seo-opengraph-structured-data.done.md)   | Technical SEO, OpenGraph & structured data           | Done                       | 0026, 0028, 0032       |
| [0034](./done/0034-mobile-responsive-polish.done.md)        | Mobile responsive layout & overflow fixes            | Done                       | 0021–0028              |
| [0035](./done/0035-design-alignment-sync.done.md)           | Public site design sync & page alignment             | Done                       | 0019–0034              |
| [0036](./0036-flagship-banner-nearest-starts.md)            | Flagship banner: pinned slides and nearest starts    | Placeholder                | 0032                   |
| [0037](./done/0037-clubs-directory-alignment.done.md)       | Clubs directory design alignment                     | Done                       | 0023, 0032, 0035       |
| [0038](./done/0038-calendar-actions-and-pagination.done.md) | Calendar season switcher, iCal subscribe & Show more | Done                       | 0021, 0032, 0035       |
| [0039](./done/0039-club-stats-and-season-switchers.done.md) | Club detail stats blocks & season switchers          | Done                       | 0023, 0026, 0037, 0038 |
| [0040](./done/0040-design-system-sync.done.md)              | Design system sync (components, heights & rhythm)    | Done                       | 0035, 0037–0039        |
| [0041](./done/0041-full-design-mobile-dark-sync.done.md)    | Full design sync, mobile screens & dark mode polish  | Done                       | 0040                   |
| [0042](./done/0042-calendar-search-discovery.done.md)       | Calendar search discovery                            | Done                       | 0032, 0033             |
| [0043](./0043-emdash-cms-foundation.md)                     | EmDash CMS foundation                                | Placeholder                | 0031                   |
| [0044](./0044-emdash-external-directory.md)                 | External clubs & events in EmDash                    | Placeholder                | 0032, 0043             |

---

## Requests to Brevly

Fields the design needs that `brevly.public.v1` doesn't return yet are collected in Brevly spec `0095-public-api-additions-rbelby.md`. Affected blocks stay hidden until then: start coordinates (map), club logo/description, track time limit/map embed, region and club stats, iCal feed, text query, locale in Public Home templates, plus `optional string code` on `PublicClubSummary` (`ListClubs`) for ACP-code sorting and deduplication without per-club `GetClub` hydration (spec [0032](./done/0032-external-calendar-clubs-and-rpc-cache.done.md)).
