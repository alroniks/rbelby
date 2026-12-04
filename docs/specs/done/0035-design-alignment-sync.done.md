# Feature Spec: 0035 - Public Site Design Sync & Page Alignment

## 1. Context & Specification (The "What")

- **Goal:** Bring the `rbel.by` codebase into full alignment with `design/rbelby.pen` (`frame: rbel.by · Public Site`, `iexz1`) across all updated components and already-built pages, remove remaining legacy `permanents` references, and close the design/code drift audited across Event, Rider, Search, Calendar, Home, Navbar, and Footer.
- **User Flow:** Visitors experience consistent visual hierarchy, typography, spacing, and interactive controls across Home (`xZTq6`), Calendar (`yqjPc`), Event (`yQgVV`, `pj7BD`, `a6hFPV`), Rider (`WvRvl`), Search (`e3N9HK`), and shared navigation (`HSUag`, `USshk`).
- **Design:** `design/rbelby.pen` frame `rbel.by · Public Site` (`iexz1`):
  - `ujUlm` (`Block / Calendar / Alerts Card`)
  - `G0Atj` / `i9inG` (`Calendar / Year Overview`)
  - `J5O1Si` (`Block / Calendar / Day Popover`)
  - `EeBRi` (`Block / Event / Row`)
  - `g7oar` / `IwlTV` (Calendar & Home sidebar `Head`)
  - `HSUag` (`Block / Common / Nav · Guest · Sign in disabled`)
  - `RCUSP` / `YlrbC` (`Block / Event / Control Timeline` Variant B) & `OvVw7` (`Block / Event / Leg Popover`)
  - `Enetl` (`Block / Home / Hero`)
  - `xZTq6` / `JOygt` / `ApFAD` / `LL8gs` / `FLP2i` (`Screen: Home`, `Next starts`, `Big rides`, `Event / Card`, 2-column CTA + Support)
  - `rZvZV` / `jIOVb` (`Why People Ride` & Proof)
  - `USshk` (`Block / Common / Footer`)
  - `QIWGV` (`How a Flèche works`), `NcvEL` (`Rider / Ride History`), `YCT3T` (`Rider / Awards`)
- **Affected Areas:** `src/styles/global.css`, `DESIGN.md`, `rbelby/site/`, `src/content.config.ts`, `src/i18n/locales/`, `src/lib/directory/`, `src/components/`, and `src/pages/dev/blocks.astro`.

## 2. Technical Plan (The "How" for this specific feature)

- **Data:**
  - `Why People Ride` Proof reads curated previous-season (`2026`) statistics from `rbelby/site/{ru,be,en}/why-people-ride.json` via `src/content.config.ts` until `brevly.public.v1` exposes regional totals (Spec `0031-01`).
  - `rbelby/site/links.json` adds `signInEnabled: boolean` (`false` while Brevly sign-in is pre-auth).
  - External event schemas allow `type: 'cycling'` alongside `brevet`, `fleche`, `fest` so non-ACP cycling events appear distinctly on the Calendar `YearOverview`.
- **Rendering:** Keep static shells prerendered with `server:defer` islands for live lists (`NextStarts`, `BigRides`, `CalendarSchedule`); keep client JS minimal and Vanilla JS only (`DayPopover`, `LegPopover`, `BigRides` horizontal scroll buttons).
- **UI/UX changes:**
  - Calendar `YearOverview` computes Belarusian public holidays (including movable Orthodox Radunitsa), multi-day 600+/Flèche spans, extended fest windows (<=14 days), pine fest homologation dates (>14 days), cycling events, span-aware corner radii, overlap corner dots, and opens an accessible Vanilla JS `DayPopover`.
  - Event `ControlTimeline` Variant B renders proportional leg segments + 4-column cue sheet with `+Δ km` leg deltas + interactive `LegPopover`.

## 3. Execution Tasks (The "Checklist")

### Phase 1: Foundation, Tokens, Content & Permanents Cleanup

- [x] Add semantic calendar, spread, and popover tokens in `src/styles/global.css` and document them in `DESIGN.md`.
- [x] Copy missing `.pen` ride images to `public/images/rbelby/`.
- [x] Remove all `permanent`/`перманент` references from `search.ts`, `fixtures.ts`, `search.test.ts`, locales, and site configs.
- [x] Update `rbelby/site/links.json`, `shell.json`, `why-people-ride.json`, `src/content.config.ts`, and `src/i18n/locales/{en,ru,be}.json`.

### Phase 2: Components & Page Alignment

- [x] Update `Navbar.astro`, `Footer.astro`, `EventRow.astro`, `CtaBand.astro`, `SupportBand.astro`, and add `EventCard.astro`.
- [x] Redesign Home sections (`Hero.astro`, `NextStarts.astro`, `BigRides.astro`, `WhyPeopleRide.astro`, `SeasonStats.astro`, `HowItWorks.astro`, `HomePage.astro`).
- [x] Redesign Calendar components (`AlertsCard.astro`, `CalendarSchedule.astro`, `MonthDivider.astro`, `calendar-helpers.ts`, `YearOverview.astro`, `DayPopover.astro`).
- [x] Align Event (`ControlTimeline.astro`, `LegPopover.astro`, `FestSteps.astro`, `ActionCard.astro`), Rider (`RiderPage.astro`), Search (`SearchPage.astro`), and `/dev/blocks`.

### Phase 3: Verification & PR

- [x] Run `npm run format`, `npm run check`, `npm run tests`, and `npm run build` with zero failures.
- [x] Visually verify desktop (`1440px`) and mobile (`375px`) pages across locales and light/dark modes.
- [x] Open PR following `.agents/skills/pr/SKILL.md`.

## 4. Drafts & Notes (Living Document)

- Operator confirmed curated 2026 Proof metrics in `rbelby/site/{ru,be,en}/why-people-ride.json`, site-wide disabled Sign In via `links.json`, Footer `Results` → `/calendar#schedule`, and full existing-page alignment scope.
