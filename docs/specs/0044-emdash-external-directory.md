# Feature Spec: 0044 - External Clubs & Events in EmDash

## 1. Context & Specification (The "What")

- **Goal:** Manage temporary non-Brevly Belarusian ACP club and calendar records (`External Club`s and `External Event`s from [ADR-0005](../adr/0005-external-directory-supplement-and-rpc-cache.md)) via EmDash CMS instead of static repo files (`rbelby/data/external-clubs.json`, `rbelby/data/external-events.json`), allowing editors to publish ride updates (`resultsUrl`, `announcementUrl`, `cancelled`/`postponed` status, dates, start places) on the live site without local edits, commits, or redeploys while Journal ([0027](./0027-journal.md)) is still postponed.
- **User Flow:**
  - _Editor:_ Edits or adds an External Event or External Club in `/_emdash/admin` and publishes → `/`, `/calendar`, `/calendar.ics`, `/clubs`, and `/search` reflect the change live. When a club later joins Brevly, Brevly's `acpCode` automatically wins deduplication on `/clubs` ([ADR-0005](../adr/0005-external-directory-supplement-and-rpc-cache.md)), and obsolete External Events are unpublished or deleted in EmDash.
  - _Visitor:_ Sees the identical unified national directory (no `"External"` badges, `ON BREVLY` pill only on Brevly-managed clubs, `_blank` + `arrow-up-right` on linked external rows/cards, no stub detail pages).
- **Design:** No UI changes; reuses existing blocks in `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) from specs [0032](./done/0032-external-calendar-clubs-and-rpc-cache.done.md), [0037](./done/0037-clubs-directory-alignment.done.md), and [0038](./done/0038-calendar-actions-and-pagination.done.md).
- **Affected Areas:** EmDash schemas (`external_clubs`, `external_events`), `src/lib/directory/` (`schemas.ts`, `merger.ts`, `index.ts`, `directory.test.ts`), `src/components/calendar/CalendarPage.astro`, `src/components/club/ClubsDirectoryPage.astro`, `src/content.config.ts`, `rbelby/data/external-*.json`, `scripts/` (seed/export CLI script), `docs/adr/0005-external-directory-supplement-and-rpc-cache.md`.

---

## 2. Technical Plan (The "How" for this specific feature)

### EmDash Collections (`routable: false`)

- **`external_clubs`:** `acpCode` (`^\d{6}$`, unique), `name`, `city` (optional), `ridersCount` (optional int), `seasonKm` (optional int), `externalUrl` (optional `http(s)://` URL).
- **`external_events`:** `slug` (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique), `seasonYear` (`2026..2100`), `clubAcpCode` (`^\d{6}$`), `name`, `type` (`brevet | fleche | fest | cycling`), `dateStart` (`YYYY-MM-DD`), `dateEnd` (optional `YYYY-MM-DD`), `distancesKm` (normalized positive km array, e.g. multi-value or comma-separated `"200, 300"` → `[200, 300]`), `startPlace` (optional), `elevationM` (optional non-negative int), `status` (`scheduled | cancelled | postponed`), `announcementUrl` (optional URL), `resultsUrl` (optional URL).
- **Permissions:** Public `getEmDashCollection()` queries return only `published` items (which require `Editor`/`Admin` role to publish), protecting live calendar and club pages even after community `Contributor` accounts are added in spec [0027](./0027-journal.md); hide or restrict both collections from `Contributor` navigation if EmDash admin config supports it.

### Async Directory Merger & Defensive Validation (`src/lib/directory/`)

- Convert `listExternalDirectoryClubs()` and `listExternalDirectoryEvents()` in `src/lib/directory/merger.ts` to `async` functions reading published EmDash entries from D1 (awaited in `CalendarPage.astro` and `ClubsDirectoryPage.astro` SSR frontmatter, and reused by `listDirectoryClubs()` / `listDirectoryEvents()`). When `CLOUDFLARE_ENV === 'dev'` (`ws-rbelby-dev`, where EmDash/D1 is omitted), gracefully return `[]` for external collections without failing.
- Keep `DirectoryRuntimeConfig` (`externalClubs`, `externalEvents`) and `BREVLY_FIXTURES=1` (`SAMPLE_EXTERNAL_CLUBS`, `SAMPLE_EXTERNAL_EVENTS`) intact so `vitest` and local fixture mode run deterministically without D1 seeding.
- Validate each EmDash row against `externalClubSchema` / `externalEventSchema` (`src/lib/directory/schemas.ts`) on read; log and skip individual invalid or duplicate rows so an editor typo never breaks `/calendar` or `/clubs`.

### Seed, Portability & Retirement

- Add a small script under `scripts/` to seed `rbelby/data/external-clubs.json` and `rbelby/data/external-events.json` into EmDash (local dev and `prod`) and export published rows back to JSON.
- After seeding and verification, remove the static `externalClubs` / `externalEvents` collections from `src/content.config.ts`, delete `rbelby/data/external-*.json`, and update ADR and Constitution docs to note D1 storage and eventual retirement once all Belarusian clubs onboard to Brevly.

---

## 3. Execution Tasks (The "Checklist")

- [ ] Define `external_clubs` and `external_events` collections (`routable: false`) in EmDash and build a JSON seed/export script in `scripts/`.
- [ ] Refactor `src/lib/directory/merger.ts` (`resolveExternalSources`, `listExternalDirectoryClubs`, `listExternalDirectoryEvents`) to async EmDash reads with per-row Zod validation, graceful invalid-row skipping, empty fallback on `CLOUDFLARE_ENV=dev`, and preserved `BREVLY_FIXTURES=1` / test overrides.
- [ ] Update `src/components/calendar/CalendarPage.astro`, `src/components/club/ClubsDirectoryPage.astro`, and `src/lib/directory/directory.test.ts`; verify `/`, `/calendar`, `/calendar.ics`, `/clubs`, and `/search`.
- [ ] Remove static `externalClubs` / `externalEvents` collections from `src/content.config.ts`, seed local and `prod`, delete `rbelby/data/external-*.json`, and update [ADR-0005](../adr/0005-external-directory-supplement-and-rpc-cache.md) and [`docs/CONSTITUTION.md`](../CONSTITUTION.md).
- [ ] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.

---

## 4. Drafts & Notes (Living Document)

- `Depends on:` [0032](./done/0032-external-calendar-clubs-and-rpc-cache.done.md), [0043](./done/0043-emdash-cms-foundation.done.md).
- Explicitly temporary operational bridge ("for a while"): cleanly decoupled from [0027](./0027-journal.md) (Journal) so `external_clubs` and `external_events` can be dropped later when all Belarusian ACP clubs run on Brevly.
- Localized Site Config (`rbelby/site/` such as `Notice Bar` or `Flagships`) stays in Git for now, though future operational slots can evaluate EmDash once [0043](./done/0043-emdash-cms-foundation.done.md) is live.
