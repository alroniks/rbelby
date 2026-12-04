# Feature Spec: 0040 - Design System Sync (April/May Refactor)

## 1. Context & Specification (The "What")

- **Goal:** Bring the `rbel.by` codebase into full alignment with the design system unifications and consistency updates documented in `docs/design-sync-log.md` and `design/rbelby.pen` (frame `rbel.by · Public Site`, `iexz1`) up to the `2026-12-05 00:24 +03:00` (`2026-12-04T21:24Z`) sync cutoff.
- **User Flow:** Visitors experience consistent control heights (`36 / 44 / 48` scale), page header/body/sidebar spacing rhythm, pine-deep (`#12352A`) photo scrims, unified shared components (`Nav`, `ClubCard` with `full | compact` density, `Banner`, `ProseCard`, `SrRosette`, `TableOfContents`, `LearnTopicCard`, `KeyFacts`, `ControlTimeline` with `schedule | result` modes, `ResultImpact`, `ResultsTableHead`, `FilterToolbar`, `BarLeaderboard`, `RouteNavigation` variants, `ActionCard` state variants), matched Home `CTA + Support` card pair, and tabular timing sheets on results and rider pages with zero `" · "` text delimiters.
- **Design:** `design/rbelby.pen` frame `rbel.by · Public Site` (`iexz1`):
  - `E5TJjw` (`Block / Common / Nav` — `guest | signed-in | sign-in-disabled`)
  - `siWiq` (`Block / Club / Card` — `full | compact`)
  - `F2TXc` (`Block / Common / Banner` — `notice | status | next-ride`)
  - `Ssa4b` (`Block / Common / Prose Card` — `collapsible: yes | no`)
  - `Kn2mx` (`Block / Rider / SR Rosette` — `earned | partial | empty`)
  - `xcNlH` (`Block / Common / On This Page` + optional share footer)
  - `PZeDH` (`Block / Learn / Topic Card`)
  - `OFySe` (`Block / Common / Key Facts`)
  - `S1B4q5` (`Block / Common / Control Timeline` — `schedule | result`)
  - `SBau0` (`Block / Result / Impact` — `sr-progress | milestones-only`)
  - `aGF3C` + `tYEtY` + `b6bVVC` (`Block / Results / Head`, `Block / Results / Rider Row`, `Block / Results / Team Head`)
  - `ElT8G` (`Block / Event / Route & Navigation` — `ready | updated | pending`)
  - `Ss3J7` (`Block / Event / Action Card` — `guest | registered | finished | cancelled`)
  - `xO4a0` + `d9iq9h` (`FilterToolbar`), `SVtdZ` (`BarLeaderboard`), `FLP2i` (Home `CTA + Support` pair), `rZvZV` (`$dist-*` spread tokens), and `J5O1Si`, `xgmBn`, `z3S4v`, `oTBjH`, `YcZMy`, `G0Atj`, `E4CPth`, `ukczD`, `j5k4VZ`, `OvVw7`, `M6Pww`, `e0sS07`, `S9Inr`, `y2yxA`, `TNL1O`.
- **Affected Areas:** `src/styles/global.css`, `DESIGN.md`, `src/i18n/locales/`, `src/layouts/Layout.astro`, `src/components/`, and `src/pages/`.

## 2. Technical Plan (The "How" for this specific feature)

- **Data:** Continue sourcing live events, clubs, results, and riders from `brevly.public.v1` through `src/lib/brevly/` and directory helpers. Fetch `getRegionalRider` on ride result pages when `entry.riderId` is present so `ResultImpact` displays authentic public Super Randonneur progress and milestones without synthesizing unavailable API fields (omitting `% paved`, fake elevation geometry, third-party planner links, and rider bib numbers).
- **Rendering:** Keep prerendered static shells and on-demand SSR pages; keep all interactivity in Vanilla JS (`Nav`, `ProseCard` collapsible toggle, `TableOfContents` multi-instance scroll spy and share copy, `ControlTimeline` / `LegPopover`, `YearOverview` / `DayPopover`).
- **UI/UX changes:**
  - Add `--color-status-success-border` and `--color-tier-gold`, align `cal-fest` with `brand-ink`, update Why People Ride spread tokens to `--color-dist-*`, and remove `--color-cal-fest-text`.
  - Unify control heights to `36 / 44 / 48` (`h-9 / h-11 / h-12`), standardize page header/body/column/sidebar spacing, replace black scrims with `brand-ink-deep`, match Home CTA + Support card pair, align `ClubsWhyJoin` header, replace `" · "` text delimiters globally, and remove redundant micro-explainers.
  - Consolidate duplicate components (`Navbar` -> `Nav`, `ClubTile` -> `ClubCard density="compact"`, `DataNotice` + `StatusBanner` -> `Banner`, `AboutCard` -> `ProseCard`, `OnThisPage` -> `TableOfContents`, `LearnCard` -> `LearnTopicCard`, `QuickFacts` + `ClubStatsBar` + inline `<dl>` facts -> `KeyFacts`, `ClubSeasonKilometres` + `ClubsInNumbers` bar card -> `BarLeaderboard`) and implement `FilterToolbar`, `ResultsTableHead`, `ActionCard` explicit variants, `SrRosette`, `ControlTimeline mode="result"`, `ResultImpact`, `EventResultsPage` tabular timing rows, `RouteNavigation` variants, and `RiderPage` horizontal breakdown strip.

## 3. Execution Tasks (The "Checklist")

### Phase 1: Spec, Tokens & Locale Keys

- [x] Add spec `0040` and register it in `docs/specs/README.md`.
- [x] Update `src/styles/global.css` (`--color-status-success-border`, `--color-tier-gold`, `cal-fest` alignment, `--color-spread-*`) and `DESIGN.md`.
- [x] Update `src/i18n/locales/{en,ru,be}.json` with matching keys and zero `" · "` delimiters.

### Phase 2: Tokens, Scrims, Control Heights & Layout Rhythm

- [x] Align `DayPopover` and `YearOverview` fest markers and dark-mode distance badge contrast.
- [x] Standardize `brand-ink-deep` photo scrims (`EventCover`, `RideResultPage`, `share-poster.ts`) and `ClubsWhyJoin` translucent card fill (`bg-white/5`) and header alignment (`lg:items-start`).
- [x] Enforce the 3-tier control height scale (`36 / 44 / 48`) and Section 4 layout rhythm, card shells, popover headers, avatar centering, Home CTA + Support card pair, and micro-explainer removals.

### Phase 3: Component Unifications & Results/Rider Redesigns

- [x] Implement unified `Nav`, `ClubCard` (`full | compact`), `Banner` (`notice | status | next-ride`), `ProseCard`, `TableOfContents`, `LearnTopicCard`, `KeyFacts`, `FilterToolbar`, `BarLeaderboard`, `ActionCard` state variants, and `RouteNavigation` (`ready | updated | pending`).
- [x] Add timing margin and SR count helpers with unit tests in `results-helpers.ts` / `results-helpers.test.ts`.
- [x] Implement `SrRosette`, `ControlTimeline` (`schedule | result`), `ResultImpact`, `ResultsTableHead`, redesigned `EventResultsPage` tabular timing rows, `RiderPage` horizontal breakdown strip, and updated `/dev/blocks` showcase.

### Phase 4: Verification

- [x] `npm run format`, `npm run tests`, `npm run check`, and `npm run build` pass.
- [x] Visually verify light and dark modes across key routes in browser.

## 4. Drafts & Notes (Living Document)

- Follows `docs/CONSTITUTION.md` §IV: `RouteNavigation` omits `% paved`, elevation chart geometry, and external planner links because `brevly.public.v1` `Track` does not expose them; `EventResultsPage` omits rider bib numbers; `ResultImpact` renders `milestones-only` when rider history is private or outside Super Randonneur distances.
- **Sync cutoff (`2026-12-05 00:24 +03:00`):** Changes saved after `2026-12-05 00:24 +03:00` (`docs/design-sync-log.md` at `00:26:32 +03:00` and `design/rbelby.pen` at `00:29:38 +03:00` — Rider page layout & career/awards redesign, upgraded Flèche team rows, extracted Share Studio / Event Link / Search Tips sidebar components, `ClubsInNumbers` club avatars & `8px` bars, `TableOfContents` `36px` share buttons, and Section 5 Journal screens) remain unsynced for a follow-up spec and are catalogued under `## Sync Status & Cutoff` in `docs/design-sync-log.md`.
