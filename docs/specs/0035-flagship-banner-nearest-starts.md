# Feature Spec: 0035 - Flagship banner: pinned slides and nearest starts

## 1. Context & Specification (The "What")

- **Goal:** The calendar's flagship banner shows what is coming up, not just a hand-picked list. Hand-pinned slides cover events outside Belarus (Paris–Brest–Paris, other foreign rides) and the occasional fest. The nearest starts from the national calendar fill the rest, so the banner stays current without editing JSON.
- **User Flow:** A visitor opens `/calendar` and sees the banner. Pinned slides come first, followed by the next starts in Belarus over the coming two months. Slides advance on their own, and the visitor can still move between them with the dots and arrows.
- **Design:** `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`): `Block / Calendar / Flagship Slider` (`l9jKmf`). An automatic slide has no photo of its own, so it needs a design for its background (club logo, route map, or a brand fallback) before it is built.
- **Affected Areas:** `src/components/calendar/FlagshipSlider.astro`, `src/components/calendar/CalendarPage.astro`, `src/lib/directory/`, `rbelby/site/{ru,be,en}/flagships.json`, `src/content.config.ts`.

## 2. Technical Plan (The "How" for this specific feature)

- **Data:** Pinned slides stay in `rbelby/site/{ru,be,en}/flagships.json`. Automatic slides come from the merged national directory (Brevly `listEvents` plus `rbelby/data/external-events.json`, spec 0032). They include every event type and distance, not only 1000 km and longer.
- **Selection:** Starts within the next 60 days, ordered by date, capped at the 3 nearest. Cancelled events are skipped. A pinned slide that points to the same event replaces the automatic one.
- **Rendering:** Same as today, inside the calendar page's `server:defer` island ([ADR-0003](../adr/0003-live-data-from-brevly.md)).
- **UI/UX changes:** The slider autoplays (interval to be decided with the design). It pauses on hover and on focus inside the banner, and it does not autoplay when `prefers-reduced-motion` is set. Dots and arrows keep working as now.

## 3. Execution Tasks (The "Checklist")

- [ ] Agree on the automatic slide's look in the design.
- [ ] Select the nearest starts from the merged directory (unit tests for the 60 day window, the cap of 3, and pinned/auto de-duplication).
- [ ] Render automatic slides after the pinned ones.
- [ ] Autoplay with pause on hover and focus, off under reduced motion.
- [ ] `npm run check`, `npm run tests` and `npm run build` pass.

## 4. Drafts & Notes (Living Document)

- Decided with the operator (2026-12-03): PBP stays pinned by hand. Automatic slides cover any start, not only 1000 km and longer. Window is two months.
- Open: autoplay interval, and whether automatic slides should also appear on the home page.
- Until this ships, `flagships.json` holds only the Paris–Brest–Paris 2027 slide.
