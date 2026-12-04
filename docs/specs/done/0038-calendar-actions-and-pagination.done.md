# Feature Spec: 0038 - Calendar Actions, iCal Subscribe & Schedule Show More

## 1. Context & Specification (The "What")

- **Goal:** Implement the remaining Calendar screen elements present in `design/rbelby.pen`: the `Season` switcher in `PageHeader`, live merged `Subscribe` (iCal `.ics`) endpoints wired to both the `PageHeader` `Subscribe` button and `AlertsCard`'s primary `Subscribe (iCal)` button, and the 20-item month-boundary `Show more` toggle for long season schedules (while keeping the `PDF` button omitted/hidden).
- **User Flow:** A visitor opens `/calendar`, switches ACP seasons (`?season=YYYY`) when rides exist in multiple seasons, clicks `Subscribe` (in `PageHeader`) or `Subscribe (iCal)` (in `AlertsCard`) to open the subscribe dialog (`webcal://`, copy feed URL, or download `.ics`), and clicks `Show N more, Month–Month` when a schedule exceeds 20 items (or jumps directly to a later `#month-YYYY-MM` / `#event-*` anchor, which auto-expands).
- **Design:** `design/rbelby.pen` frame `rbel.by · Public Site` (`iexz1`):
  - `yqjPc` (`rbel.by Screen: Calendar`) — `PageHeader` `Actions` (`Season`, `Subscribe`) and `Show more` button (`qvCvW`)
  - `ujUlm` (`Block / Calendar / Alerts Card`) — primary lime `Subscribe (iCal)` button + dark-outline `Telegram Alerts` button
- **Affected Areas:** `docs/specs/`, `docs/tickets/`, `src/components/calendar/`, `src/lib/calendar-ics.ts`, `src/pages/**/calendar.ics.ts`, and `src/i18n/locales/{en,ru,be}.json`.

## 2. Technical Plan (The "How" for this specific feature)

- **Data:**
  - Filter merged Brevly + External events by ACP season (`Nov 1 (year - 1) – Oct 31 (year)`) via `getEventAcpSeasonYear` and `extractAvailableSeasonYears`, fixing cross-season leakage into the default season list.
  - Serve a live RFC 5545 `.ics` feed at `/calendar.ics`, `/be/calendar.ics`, and `/en/calendar.ics` merging Brevly and External Club rides (excluding non-ACP `cycling` entries), with exclusive `DTEND;VALUE=DATE`, UTF-8 75-octet folding, `?season=` filtering, and `?download=1` attachment mode.
- **Rendering:**
  - Render `PageHeader` + `CalendarHeaderActions` inside the `server:defer` `CalendarSchedule` island (passing explicit `lang` and `currentPath` to `PageHeader` / `Breadcrumbs`) with a matching `CalendarPage` `slot="fallback"`, and mount `CalendarSubscribeDialog` once at layout level.
  - Keep complete month groups visible until reaching `>= 20` displayed items via `partitionMonthGroupsForShowMore`, revealing later month groups on click or `?all=1` (plus automatic expansion when targeting hidden anchors).
- **UI/UX changes:**
  - `CalendarHeaderActions.astro`: interactive `Season` dropdown (`navigate` via `astro:transitions/client`) when `> 1` season exists, static pill otherwise, plus `Subscribe` trigger; `PDF` button omitted.
  - `AlertsCard.astro`: lime primary `Subscribe (iCal)` trigger + dark-outline `Telegram alerts` link (`calendar.alerts.body` updated accurately without claiming a Brevly bot).
  - `CalendarSubscribeDialog.astro`: native `<dialog>` with `webcal://` calendar open link, feed URL copy input, and `.ics` download link.

## 3. Execution Tasks (The "Checklist")

### Phase 1: Spec, Season & Show-More Helpers, and iCal Feed

- [x] Document Spec `0038`, update `docs/specs/README.md`, and update `docs/tickets/0031-01-brevly-api-gap-blocks.md`.
- [x] Extend `src/components/calendar/calendar-helpers.ts` and `calendar-helpers.test.ts` with `season` / `all` filters, `getEventAcpSeasonYear`, `extractAvailableSeasonYears`, `partitionMonthGroupsForShowMore`, and standalone/range month formatting.
- [x] Add `src/lib/calendar-ics.ts`, `src/lib/calendar-ics.test.ts`, and `/calendar.ics`, `/be/calendar.ics`, `/en/calendar.ics` API routes.

### Phase 2: UI Components & Verification

- [x] Add `CalendarSubscribeDialog.astro` and `CalendarHeaderActions.astro`; update `AlertsCard.astro`, `CalendarFinder.astro`, `CalendarSchedule.astro`, `CalendarPage.astro`, and `src/i18n/locales/{en,ru,be}.json`.
- [x] Verify `npm run format`, `npm run check`, `npm run tests`, `npm run build`, and Playwright end-to-end checks.

## 4. Drafts & Notes (Living Document)

- `PDF` export button in `yqjPc` remains intentionally hidden pending future print/PDF scope.
