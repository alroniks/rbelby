---
id: 0020-01
spec: 0020
title: Switch internal events directory links to calendar
status: ready
depends_on: []
scope:
  - src/components/Navbar.astro
  - rbelby/site/*/shell.json
  - rbelby/site/*/home.json
  - src/components/home/*
  - src/components/common/NotFoundPage.astro
  - src/components/event/EventPage.astro
  - src/components/club/*
---

# 0020-01: Switch internal events directory links to calendar

## Goal

Every remaining internal `/events` directory link across navigation, Site Config JSON, Home, 404, Event fallback, and Clubs points directly to `/calendar`, so visitors stop landing on the legacy M0 `/events` page now that `/calendar` (`0021`), `/events/[id]` (`0022`), and Workers live data (`0031`) are in production.

## Read first

- `docs/specs/0020-vault-cleanup-redirects.md`
- `docs/specs/done/0021-calendar.done.md`
- `docs/specs/done/0022-event-page.done.md`
- `src/components/Navbar.astro`
- `rbelby/site/{ru,be,en}/shell.json`
- `rbelby/site/{ru,be,en}/home.json`
- `src/components/home/HomePage.astro`
- `src/components/home/NextStarts.astro`
- `src/components/common/NotFoundPage.astro`
- `src/components/event/EventPage.astro`
- `src/components/club/ClubsDirectoryIsland.astro`
- `src/components/club/ClubDetailView.astro`

## Do

1. Update `src/components/Navbar.astro` so the primary Brevets/Calendar navigation item links to `translatePath('/calendar')` while keeping `canonicalPath.startsWith('/calendar') || canonicalPath.startsWith('/events/')` active-state matching for `/events/[id]` event detail pages (`0022`).
2. Update Site Config in `rbelby/site/{ru,be,en}/shell.json` (`notice` Notice Bar link and `rideLinks` calendar entry) and `rbelby/site/{ru,be,en}/home.json` (`primaryHref`) from `/events` to `/calendar`.
3. Update `src/components/home/HomePage.astro` (`viewAllHref="/calendar"`) and `src/components/home/NextStarts.astro` (empty-state button `href={translatePath('/calendar')}` and `"All fests"` link `${translatePath('/calendar')}?type=fest`).
4. Update `src/components/common/NotFoundPage.astro` `calendarHref` from `translatePath('/events', lang)` to `translatePath('/calendar', lang)` so the search form submits `/calendar?q=` and the CTA opens `/calendar`.
5. Update `src/components/event/EventPage.astro` (`unavailable` `PageHeader` breadcrumb `href: '/calendar'`).
6. Update `src/components/club/ClubsDirectoryIsland.astro` (empty-state `href={translatePath('/calendar')}`) and `src/components/club/ClubDetailView.astro` (`calendarHref = translatePath('/calendar')` and empty-state `primaryHref="/calendar"`).

## Don't

- Don't change `/events/{id}` detail links pointing to individual Brevet, Fest, or Flèche pages (`0022`).
- Don't delete the legacy M0 `/events` page or add wildcard `/events/*` redirects here (that belongs to Spec `0020` after `0025`).

## Acceptance

- [ ] No navigation item, Site Config JSON (`shell.json`, `home.json`), Home block, `404` search/CTA, Event fallback breadcrumb, or Club block links to the `/events` directory root; `/events/{id}` detail links remain intact.
- [ ] `Navbar.astro` stays active on `/calendar` and `/events/{id}` routes across `ru`, `be`, and `en`.
- [ ] `npm run format`, `npm run check`, and `npm run build` pass.

## Notes

- Promoted to `status: ready` ahead of Spec `0020` vault deletion because `/calendar` (`0021`), `/events/[id]` (`0022`), and the live Brevly API (`0031`) are already live on `rbel.by`.
