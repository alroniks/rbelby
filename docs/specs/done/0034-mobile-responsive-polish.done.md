# Feature Spec: 0034 - Mobile Responsive Layout & Overflow Fixes

## 1. Context & Specification (The "What")

- **Goal:** Eliminate horizontal whole-page scrolling / left-right touch dragging and cramped mobile overflow across `320px–430px` viewports on all public pages (`ru`, `be`, `en`).
- **User Flow:** _Rider opening `rbel.by` inside Telegram's in-app browser or mobile Safari (`320px–390px`):_ Every page (Home, Calendar, Event, Results, Ride Result, Rider, Clubs, Club, Learn, Search, 404) renders within `100vw` with zero horizontal page drag, legible display headlines, unclipped buttons/badges, and properly contained scrollable tables.
- **Audit Baseline (2026-12-03, Orca mobile browser with `BREVLY_FIXTURES=1`):**
  Auditing all 22 fixture-backed routes at `375×812` and `320×568` caught **8 routes blowing out the browser viewport** (`vw / docW > requested width`) plus **internal flex/grid/table overflows on almost every page**, including:
  - `/` (`home-ru`): `407px` at `375px` (`+32px`), `380px` at `320px` (`+60px`) — `<h1> СТАНЬ СУПЕРРАНДОННЁРОМ` (`440px` unbreakable Cyrillic word).
  - `/be/` (`home-be`): `392px` at `375px` (`+17px`), `364px` at `320px` (`+44px`) — `<h1> СТАНЬ СУПЕРРАНДАНЁРАМ` (`409px` unbreakable word).
  - `/events/4100000000001` (`320→334px`), `/events/4100000000010` (`320→352px`) — implicit single-column CSS grid track without `minmax(0, 1fr)` letting child `overflow-x-auto` tables/ShareCard widen the page grid (`318px–336px` inside `288px`).
  - `/results/6100000000001` (`ride-result`): `grid` widens to `351px` at `375px` and `367px` at `320px` (Sidebar 2×2 Share grid `"Скопировать ссылку"` = `351px > 343px`, plus unbreakable `ФИНИШИРОВАЛ · СБ, 12 СЕНТ. 2026 Г.` pill `305px > 288px`).
  - `/riders/8100000000001` (`320→332px`), `/clubs` (`320→330px`), `/clubs/2100000000001` (`320→360px`), `/learn/awards` (`320→356px`).
- **Affected Areas:** `src/styles/global.css`, `src/components/Footer.astro`, `src/components/home/Hero.astro`, `src/components/home/ClubTile.astro`, `src/components/common/PageHeader.astro`, `src/components/common/SectionHeader.astro`, `src/components/common/CtaBand.astro`, `src/components/Button.astro`, `src/components/calendar/FlagshipSlider.astro`, `src/components/event/EventPage.astro`, `src/components/event/EventCover.astro`, `src/components/event/StatusBanner.astro`, `src/components/event/ShareCard.astro`, `src/components/results/EventResultsPage.astro`, `src/components/results/RideResultPage.astro`, `src/components/rider/RiderPage.astro`, `src/components/club/ClubsDirectoryPage.astro`, `src/components/club/ClubDetailView.astro`, `src/components/club/ClubHeader.astro`, `src/components/learn/LearnDetailPage.astro`, and `src/components/search/SearchPage.astro`.

## 2. Technical Plan (The "How" for this specific feature)

All fixes strictly obey [CONSTITUTION.md](../../CONSTITUTION.md) and `DESIGN.md` (semantic tokens only, Tailwind CSS 4 utility classes, no desktop visual regressions at `>= 1024px`).

### Root Fixes Mapped to Observed Defects

1. **Root Horizontal Drag Guard (`src/styles/global.css`):**
   - Set `overflow-x: clip;` on `html, body` (explicitly **`clip`, NOT `hidden`**, so `lg:sticky` sidebars on Event, Search, Ride Result, Rider, and Learn pages continue sticking properly). This acts as a belt-and-suspenders guard while every element-level overflow below is fixed at the source.
2. **Constrain Mobile Grid Tracks to `minmax(0, 1fr)`:**
   - Two-column desktop layouts using `grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]` currently default to `grid-cols-1` (`minmax(auto, 1fr)`) below `lg`, which expands the entire grid to the `min-content` width of wide children (`351px` Share grid or scrollable tables).
   - Switch to `grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]` and ensure `<aside>` / sidebar column containers carry `min-w-0` in `EventPage.astro`, `RideResultPage.astro`, `RiderPage.astro`, and `SearchPage.astro` (plus `min-w-0` on `ClubDetailView.astro` aside).
3. **Fluid Mobile Display Typography (`clamp`) for Long Cyrillic Compounds:**
   - Replace fixed `text-[40px]` in `Hero.astro` (`СТАНЬ СУПЕРРАНДОННЁРОМ` = `440px`, `СТАНЬ СУПЕРРАНДАНЁРАМ` = `409px`) with `text-[clamp(1.625rem,7.2vw,2.5rem)] sm:text-[56px] lg:text-[80px]` plus `max-w-full wrap-break-word`.
   - Apply fluid mobile lower-bounds (`text-[clamp(1.625rem,7vw,2.25rem)] sm:...`) and `wrap-break-word` to large uppercase `<h1>` headings in `PageHeader.astro`, `EventCover.astro`, `EventResultsPage.astro`, `RideResultPage.astro`, `RiderPage.astro`, and `ClubHeader.astro`, eliminating the `341px` overflow on `/learn/awards` and `293px` overflow on `/events/4100000000007`.
4. **Share Card 2×2 Grid (`ShareCard.astro`, `RideResultPage.astro`, `RiderPage.astro`):**
   - Long Russian labels (`"Скопировать ссылку"`) inside `grid-cols-2` exceed the mobile sidebar width (`351px > 343px` on `375px` screens and `> 288px` on `320px`).
   - Change the button container to `grid grid-cols-1 gap-2 min-[400px]:grid-cols-2`, add `min-w-0` on each button/link, and use compact mobile card padding (`p-5 sm:p-6`).
5. **Footer Mobile Two-Column Overflow (`Footer.astro`):**
   - Every route flagged `Footer` (`scrollW=163 > 152` at `375px` and `301 > 288` at `320px`) because `grid-cols-2 gap-10` squeezes `"Фестивали и перманенты"` + `СКОРО` badge.
   - Change line 108 to `grid grid-cols-2 gap-x-5 gap-y-8 sm:flex sm:flex-row sm:gap-16 xl:gap-24`, add `min-w-0` on each column wrapper, and allow `flex-wrap` (`gap-x-2 gap-y-1`) on the `"soon"` label + badge row.
6. **`ClubTile.astro` Platform Row Wrapping (`line 59`):**
   - Top row `flex h-[22px] items-center gap-1.5` overflows at `320px` (`272px > 248px`) when `ACP 520xxx`, `НА BREVLY`, and `6 заездов` sit on one nowrap line.
   - Replace `h-[22px]` with `min-h-[22px] flex-wrap gap-x-1.5 gap-y-1` (pushing trailing event count cleanly with `ml-auto` when wrapped).
7. **Section Headers (`SectionHeader.astro`, `ClubDetailView.astro`, `RideResultPage.astro`, `SearchPage.astro`):**
   - Header rows with `flex items-center justify-between gap-4` + `whitespace-nowrap` action link overflow at `320px` (`344px > 288px` on `ClubDetailView`).
   - Add `flex-wrap gap-x-4 gap-y-2`, `min-w-0` on the heading, and `text-[20px] leading-tight sm:text-[24px]`.
8. **Graceful Pill Button Wrapping on Narrow Viewports (`Button.astro`, `CtaBand.astro`, `StatusBanner.astro`, `FlagshipSlider.astro`, `RiderPage.astro`, `EventResultsPage.astro`):**
   - Long Russian pill CTAs (`"СОЗДАТЬ КЛУБ НА BREVLY"` `290px > 240px`, `"КВАЛИФИКАЦИОННЫЕ БРЕВЕТЫ"`, `"ГЛОБАЛЬНЫЙ ПРОФИЛЬ BREVLY"`, `"СВЯЗАТЬСЯ В TELEGRAM"`) have hardcoded `h-12`/`h-11` + `whitespace-nowrap`.
   - Use `max-w-full min-h-11 h-auto py-2.5 whitespace-normal text-center leading-tight sm:h-11 sm:py-0 sm:whitespace-nowrap` (matching button height tokens) so multi-word CTAs wrap cleanly inside cards on `320px–375px` screens.
9. **Ride Result Status Pill (`RideResultPage.astro`):**
   - Change the hero status + date pill from forced single-line (`whitespace-nowrap` / unbreakable padding) to `max-w-full flex-wrap` or wrap-friendly text (`whitespace-normal` below `sm`), fixing the `305px > 288px` hero blowout at `320px`.
10. **Learn Markdown Tables (`LearnDetailPage.astro` & `remark` / wrapper):**
    - On `/learn/awards`, the distance/title Markdown `<table>` (`306px`) exceeds `<article>` (`288px`) at `320px`.
    - Wrap rendered Markdown tables in an accessible scrollable container (`overflow-x-auto`) or apply compact cell padding (`px-3 py-2.5 sm:px-[18px] sm:py-3`) and responsive table containment inside `LearnDetailPage.astro` without shrinking desktop spacing.

## 3. Execution Tasks (The "Checklist")

- [x] Phase 1: Add `html, body { overflow-x: clip; }` in `src/styles/global.css` and fix mobile grid tracks (`grid-cols-[minmax(0,1fr)]` + sidebar `min-w-0`) across `EventPage`, `RideResultPage`, `RiderPage`, and `SearchPage`.
- [x] Phase 2: Apply fluid mobile `clamp()` heading sizes + `wrap-break-word` in `Hero.astro`, `PageHeader.astro`, `EventCover.astro`, `EventResultsPage.astro`, `RideResultPage.astro`, `RiderPage.astro`, and `ClubHeader.astro`.
- [x] Phase 3: Fix overflowing cards, buttons, and footers in `Footer.astro`, `ShareCard.astro`, `RideResultPage.astro`, `RiderPage.astro`, `ClubTile.astro`, `SectionHeader.astro`, `ClubDetailView.astro`, `Button.astro`, `CtaBand.astro`, `StatusBanner.astro`, `FlagshipSlider.astro`, and `LearnDetailPage.astro`.
- [x] Phase 4: Re-run live Orca mobile viewport validation across all 22 routes at `375×812` and `320×568` (`ru`, `be`, `en`), confirming `window.innerWidth === requestedWidth`, `document.documentElement.scrollWidth <= window.innerWidth`, zero unclipped elements past `vw`, and visually inspecting mobile screenshots.
- [x] Phase 5: Run `npm run format`, `npm run check`, `npm run tests`, and `npm run build` cleanly.

## 4. Drafts & Notes (Living Document)

- Audited via Orca embedded browser (`--width 375 --height 812 --mobile` and `--width 320 --height 568 --mobile`) against `BREVLY_FIXTURES=1` on `main` (`f8a96a8`).
- Important: Use `overflow-x: clip` rather than `overflow-x: hidden` on `html, body` so desktop `lg:sticky` sidebars are unaffected.
