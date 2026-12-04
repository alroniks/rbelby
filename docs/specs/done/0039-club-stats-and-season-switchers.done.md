# Feature Spec: 0039 - Club Detail Stats Blocks & Season Switchers

## 1. Context & Specification (The "What")

- **Goal:** Restore the missing stats blocks on `/clubs/[id]` (`ClubStatsBar`, `ClubRidingTogether`, and `ClubSeasonKilometres`), add a header `?season=YYYY` switcher matching `/calendar`, and replace the hidden pill switcher inside `RiderPage` `Season Story` with the reusable `Control / Season Picker` (`NBriu`).
- **User Flow:**
  - On `/clubs/[id]`, visitors see top-level club metrics (`Next start`, `Season distance`, `Members`, `Events`, `Finishes`), `Upcoming events`, `Riding together in {year}`, `Season kilometres`, and `Past events in {year}`, switching ACP seasons via the header season control while preserving `Upcoming events`.
  - On `/riders/[id]`, visitors always see the `Control / Season Picker` (`‹ | 📅 Season YYYY ▾ | ›`) in `Season Story`, stepping across available ACP seasons or showing disabled arrows for single-season riders.
- **Design:** `design/rbelby.pen` frame `rbel.by · Public Site` (`iexz1`):
  - `i9VnI` (`rbel.by Screen: Club`) — `Club Stats` (`HWxRs`), `Riding Together` (`Q577HI`), `Season Kilometres` (`SVtdZ`), and `Edge: Club · no events yet` (`z2zebO`).
  - `WvRvl` (`rbel.by Screen: Rider`) — `Block / Rider / Season Story` (`M6Pww`) with `Control / Season Picker` (`NBriu`).
- **Affected Areas:** `docs/specs/`, `docs/tickets/`, `src/components/club/`, `src/components/common/SeasonPicker.astro`, `src/components/rider/RiderPage.astro`, `src/lib/brevly/fixtures/riders.json`, and `src/i18n/locales/{en,ru,be}.json`.

## 2. Technical Plan (The "How" for this specific feature)

- **Data:**
  - Compute available ACP seasons, `nextStartLabel`, season event counts, published finisher totals, and season-filtered `pastEvents` from `GetClub` (`upcomingEvents` + `pastEvents`) without synthesizing unavailable `brevly.public.v1` fields (`membersCount`, `seasonKm`, milestone counts, or member km bars).
  - Add a historical `2025` ride to fixture rider `8100000000001` so multi-season switching is locally testable alongside 1-season fixture rider `8100000000002`.
- **Rendering:**
  - Render `ClubHeader` season control, `ClubStatsBar`, `ClubRidingTogether`, and `ClubSeasonKilometres` when `hasEvents` is true; keep `Edge: Club · no events yet` (`z2zebO`) uncluttered with `EmptyState` + sidebar when `hasEvents` is false.
  - Set `robots="noindex, follow"` when `?season=` is present on `/clubs/[id]` while preserving clean canonical URLs.
- **UI/UX changes:**
  - Show localized `Soon` placeholder badges for metrics gated on Brevly spec `0095`, while exposing typed optional props ready for live wiring in ticket `0031-01`.
  - Build `src/components/common/SeasonPicker.astro` matching `NBriu` and use it inside `RiderPage.astro` `Season Story`.

## 3. Execution Tasks (The "Checklist")

- [x] Document Spec `0039`, update `docs/specs/README.md`, and update `docs/tickets/0031-01-brevly-api-gap-blocks.md`.
- [x] Add club season extraction, selection, and summary helpers in `src/components/club/format.ts` and `format.test.ts`.
- [x] Add RU/BE/EN locale keys and update `src/lib/brevly/fixtures/riders.json`.
- [x] Implement `src/components/common/SeasonPicker.astro` and wire it into `src/components/rider/RiderPage.astro`.
- [x] Implement `ClubStatsBar.astro`, `ClubRidingTogether.astro`, `ClubSeasonKilometres.astro`, and update `ClubHeader.astro` and `ClubDetailView.astro`.
- [x] Verify `npm run format`, `npm run check`, `npm run tests`, `npm run build`, and Playwright end-to-end checks.

## 4. Drafts & Notes (Living Document)

- `About the club` (`VXKnc`) and `Recent Finishes` (`jONZo`) remain intentionally hidden on `/clubs/[id]` until Brevly spec `0095` exposes club descriptions and finisher streams.
