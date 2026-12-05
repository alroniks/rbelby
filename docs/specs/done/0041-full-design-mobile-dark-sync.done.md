# Feature Spec: 0041 - Full Design Sync, Mobile Screens, and Dark Mode Polish

## 1. Context & Specification (The "What")

- **Goal:** Finish syncing the Astro codebase with the remaining unsynced desktop updates in `design/rbelby.pen` (beyond Spec [`0040`](./0040-design-system-sync.done.md) up to `2026-12-05 01:48 +03:00`), apply all `Pages · Mobile` (`uk4H5`, `390 px` touch viewport) responsive layouts, and polish dark mode (`:root.dark` & `.on-dark`) surfaces, native selects, and medal tier tokens. Section 5 (Journal screens `dQ6xn`, `qR1T5`, `qKIKx`, `sGJwv` and Journal-only blocks `u8v82`, `lQ7Vk`, `nLPYV`) stays deferred until Spec [`0027`](../0027-journal.md).
- **User Flow:** Visitors on desktop (`1440 px`) and mobile (`320–390 px`), in both light and dark themes, navigate streamlined Rider profiles, Club headers with Share actions, Flèche team results with rider-finish pips and 360 km qualification deltas, Result share studio cards with Story / Post / Link card switcher + Canvas export, extracted sidebar blocks, and mobile-optimized Calendar, Event, Results, Clubs, Learn, and Search pages without horizontal overflow.
- **Design:** `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`):
  - Desktop & component updates: `Screen: Rider` (`WvRvl`, `y2yxA`, `M6Pww`, `gaeEO`, `YCT3T`, `NcvEL`, `S9Inr`, `fD3SM`), `Edge: Rider · private profile` (`WNHbA`), `Block / Club / Header` (`DcNuR`, `srtL5`), `Screen: Results · Flèche teams` (`wFtEg`, `b6bVVC`, `u95mB8`), `Block / Result / Share Studio` (`A221a`, `oTBjH`, `G7cFJi`), `Block / Result / Event Link` (`mdCOu`), `Block / Common / Search Tips` (`jK4r8`), `Block / Clubs / In Numbers` (`avo44` → `bZWud`), `Block / Common / On This Page` (`xcNlH`).
  - Mobile screens (`Pages · Mobile` `uk4H5`): `w6a9tB` (`Nav`), `Hb1Mh` (`Footer`), `tHceC` (`Home`), `rqUBV` (`Calendar` + `di2JS`), `i669kE` (`Event`), `XGrZu` (`Results` + `Z8DDrT` + `PFzoA`), `TWPWO` (`Ride Result`), `bDzhd` (`Rider`), `Nv2LJ` (`Clubs`), `bk6cC` (`Club`), `Zq7o6` (`Learn`), `SU8Yi` (`Search`).
- **Affected Areas:** `src/styles/global.css`, `DESIGN.md`, `src/i18n/locales/{en,ru,be}.json`, `src/lib/brevly/fixtures/results.json`, `src/components/{rider,club,results,common,event,calendar,home,learn,search}/`, `src/components/{Nav,Footer}.astro`, `src/pages/dev/blocks.astro`, `docs/design-sync-log.md`.

## 2. Technical Plan (The "How" for this specific feature)

- **Data:** Uses existing `brevly.public.v1` fields (`PublicRegionalRider`, `PublicFlecheTeamResult`, `PublicRideResult`, `PublicEvent`, `PublicClub`) strictly without fabricating unsupported API fields ([`docs/CONSTITUTION.md`](../../CONSTITUTION.md) §IV). Flèche team fixtures added in `src/lib/brevly/fixtures/results.json` for event `4100000000008`.
- **Rendering:** Preserves existing static/SSR rendering split ([ADR-0003](../../adr/0003-live-data-from-brevly.md)) and progressive-enhancement vanilla JS scripts. Mobile ActionCard hoisting on Event and Club uses non-duplicated DOM IDs / scoped selectors so desktop and mobile stay clean and accessible.
- **UI/UX changes:**
  1. Tokens & Dark Mode: add `color-scheme: light` / `:root.dark { color-scheme: dark }`, `<select> option` surface styling, and `--color-tier-silver`, `--color-tier-bronze`, `--color-tier-prime` tokens.
  2. Desktop sync: full `RiderPage` 4-stage redesign (`Season Story` km-on-top, `.on-dark` pine `All-time Career` band, full-width `Awards` strip with expand toggle, uncarded `Ride History` + right sidebar); `ClubHeader` share button; `TeamRow` + `ResultsTableHead mode="fleche"`; extracted `ShareStudio` (with Canvas Story `1080×1920` & Post `1080×1350` PNG export), `ResultEventLink`, `SearchTips`; `ClubsInNumbers` avatars + `sm` bars; `TableOfContents` `h-9` share pills; `PrivateRiderState` band shell.
  3. Mobile sync (`390 px` touch viewport): compact mobile chrome (`NoticeBar`, `Nav` with bordered inactive `Search`, solid `bg-brand-ink` active `Search`, and borderless `bg-surface-muted` `Theme` & `Menu` buttons per `w6a9tB`/`I80xF`, `Footer`), full-width stacked Home Hero CTAs, Calendar mobile swipe hint + inline day sheet + compact collapsed finder bar, hoisted ActionCards & 2×2 `KeyFacts` on Event/Club, mobile Results cards with top-right StatusChip + 4-col splits + Total/homologation footer, compact Result/Club/Rider headers, `LearnTopicCard` horizontal mobile row, and `SearchPage` 48px mobile input + scrollable tabs.

## 3. Execution Tasks (The "Checklist")

- [x] Track Spec 0041 in `docs/specs/README.md` and update `docs/design-sync-log.md`.
- [x] Update dark mode tokens, `color-scheme`, `--color-tier-*` tokens, `DESIGN.md`, and `en`/`ru`/`be` i18n copy (zero `" · "` delimiters).
- [x] Add unit-tested helpers (`results-helpers.ts`, `result-share-poster.ts`) and Flèche team fixtures (`results.json`).
- [x] Sync all remaining non-Journal desktop blocks and screens (`RiderPage`, `PrivateRiderState`, `ClubHeader`, `TeamRow`, `ResultsTableHead`, `EventResultsPage`, `ShareStudio`, `ResultEventLink`, `SearchTips`, `ClubsInNumbers`, `TableOfContents`, `/dev/blocks`).
- [x] Apply mobile (`Pages · Mobile` `uk4H5`) responsive layouts across chrome, Home, Calendar, Event, Results, Ride Result, Rider, Clubs, Club, Learn, and Search without horizontal overflow.
- [x] Run `npm run format`, `npm run tests`, `npm run check`, `npm run build`, and visual verification in light & dark mode at `1440px`, `390px`, and `320px`.

## 4. Drafts & Notes (Living Document)

- Decision (`docs/CONSTITUTION.md` §IV): `PublicRegionalRider` does not return rider city, tried count, or DNF count, and `PublicFlecheTeamResult` only carries control names when `splits[]` exist on members. Components render truthful derived values and omit unavailable fields cleanly.
- API dependency (`PrivateRiderState`): `PrivateRiderState.astro` is showcased on `/dev/blocks`; live `/riders/[id]` routing continues to serve `404` on `not_found` until `brevly.public.v1` (`GetRegionalRider`, Brevly spec `0067`) exposes a distinct privacy signal.
- Journal Spec `0027` (`Screen: Journal`, `Journal · Interviews`, `Article · Ride Report`, `Article · Interview`) remains intentionally deferred.
