---
id: 0021-01
spec: 0021
title: Align Calendar layout, Finder, Year Overview, and edge states with design
status: ready
depends_on: []
scope:
  - src/components/calendar/**
  - src/i18n/**
  - rbelby/site/*/flagships.json
---

# 0021-01: Align Calendar layout, Finder, Year Overview, and edge states with design

## Goal

Bring `/calendar` (`0021`) into full visual and behavioral alignment with `design/rbelby.pen` (`Screen: Calendar` `yqjPc`, `AH4z2`, `YFw8b`, `a2ntkO`, and `G0Atj`), removing duplicated fests, fixing page canvas and Year Overview layout, aligning edge states, and enabling computable Finder filters.

## Read first

- `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `Calendar` (`yqjPc`), `Edge: Calendar · live data unavailable` (`AH4z2`), `Edge: Calendar · nothing published` (`YFw8b`), `Calendar / Finder` (`a2ntkO`), `Calendar / Year Overview` (`G0Atj` / `i9inG`), `Calendar / Alerts Card` (`ujUlm`).
- `docs/specs/done/0021-calendar.done.md`
- `src/components/calendar/CalendarPage.astro`
- `src/components/calendar/CalendarSchedule.astro`
- `src/components/calendar/CalendarFinder.astro`
- `src/components/calendar/YearOverview.astro`
- `src/components/calendar/FlagshipSlider.astro`
- `src/components/calendar/calendar-helpers.ts`
- `src/components/calendar/calendar-helpers.test.ts`

## Do

1. **Page canvas & spacing (`yqjPc`):** In `src/components/calendar/CalendarPage.astro`, switch `<main>` from `bg-surface-page` to `bg-surface` with design spacing (`py-10 sm:pt-12 sm:pb-24`, container `gap-8 sm:gap-10`). Support an empty `slides: []` array cleanly in `FlagshipSlider.astro` (render nothing when empty).
2. **Edge states & island boundary (`AH4z2`, `YFw8b`):** Move `FlagshipSlider` and `CalendarFinder` inside `CalendarSchedule.astro` (passing `flagshipSlides` from `CalendarPage.astro` alongside a clean loading skeleton fallback in `CalendarPage.astro`) so:
   - When `eventsResult.status !== 'ok'` (`AH4z2`), `DataNotice` renders **full-width at the top of `Body`** above `FlagshipSlider` and `CalendarFinder`.
   - When `allSeasonEvents.length === 0 && !filtered` (`YFw8b`), `FlagshipSlider` and `CalendarFinder` are omitted and `Body` renders only the 2-column `EmptyState` + `Sidebar` (`AlertsCard` + any open fests) layout.
   - When season events exist (`yqjPc`), pass live `matchedCount={events.length}` and `totalCount={allSeasonEvents.length}` into `CalendarFinder`.
3. **Deduplicate Fests (`yqjPc` `eOxRF`):** When `showSidebarFests` is true (`!filters.month && filters.type !== 'fest'`), render `FestTile`s in the right `Sidebar` only: omit `group.fests` from the left month sections, skip month sections where `group.rides.length === 0`, and pass `group.rides.length` to `MonthDivider`. When `filters.type === 'fest'` or `filters.month` is active, render `group.fests` in the main column (`2-col` grid).
4. **Align `CalendarFinder` (`a2ntkO`):**
   - Remove the always-visible primary `"Apply"` button from Row 1; auto-submit the `<form>` when `month` or `type` `<select>` changes via progressive-enhancement vanilla JS, keeping a `<noscript>` submit button for JS-disabled browsers.
   - Extend `CalendarFilters`, `parseCalendarFilters`, and `buildCalendarHref` in `calendar-helpers.ts` with computable chips (`weekends?: boolean`, `open?: boolean`), filtered server-side in `CalendarSchedule.astro` after `listEvents`:
     - **`Weekends only`** (`?weekends=1`, `CalendarDays` icon): matches rides whose `window.dateStart` falls on Saturday/Sunday and fests whose window includes a weekend day.
     - **`Registration open`** (`?open=1`, `CircleDot` icon): matches events where `resolveEventState(ev, now, lang, t).status === 'open'`.
   - Render the right-aligned `"X of Y events"` count (`Z2ZSt`) next to `Reset` (`W3h7XW`) in Row 2 (add localized i18n keys as needed in `src/i18n/`).
5. **Align `YearOverview` (`G0Atj` / `i9inG`):**
   - Change the header title from `font-heading text-[18px] font-extrabold` to `font-body text-[16px] font-semibold` (`pf7zZ`).
   - Change the month grid from `xl:grid-cols-6` to `lg:grid-cols-6` (2 rows × 6 months on desktop, `gap-6`) and remove the non-design per-month pill count badge (`month.eventCount`) next to `month.shortLabel`.
   - Use `bg-surface-muted` for weekend legend swatches and weekend day cells against the `bg-surface` card so contrast matches `G0Atj`.
6. **Tests:** Add/update unit tests in `src/components/calendar/calendar-helpers.test.ts` covering `weekends` and `open` filter parsing, URL serialization, filtering logic, and month-ride counts.

## Don't

- Don't implement API-gated controls belonging to `0031-01` or `0029` (text search `?q=`, `WHERE` geolocation filter, `PBP qualifiers` chip, iCal export, PDF export, or `List | Map` toggle).
- Don't touch `design/rbelby.pen`.

## Acceptance

- [ ] `/calendar` renders on `bg-surface`, never duplicates fests between month lists and the sidebar, and matches `AH4z2` and `YFw8b` edge layouts.
- [ ] `CalendarFinder` auto-submits selects cleanly, supports `?weekends=1` and `?open=1` filter chips, and shows `"X of Y events"` next to `Reset`.
- [ ] `YearOverview` matches `G0Atj` (2×6 grid on `lg+`, `Montserrat 16px SemiBold` title, no pill count badge).
- [ ] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.

## Notes

- `EventRow` / `FestTile` deduplication across Calendar, Club, and Home is tracked separately in `0022-01` so each PR stays small.
- Keep `flagships.json` working cleanly whether populated with curated slides or empty (`"slides": []`) in early season.
