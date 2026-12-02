---
id: 0020-01
spec: 0020
title: Switch internal events directory links to calendar
status: draft
depends_on: []
scope:
  - src/components/Navbar.astro
  - rbelby/site/*/shell.json
  - src/pages/404.astro
  - src/components/club/*
  - src/components/home/*
  - rbelby/site/*/home.json
---

# 0020-01: Switch internal events directory links to calendar

## Goal

All remaining internal `/events` directory links point directly to `/calendar` once specs `0021` (Calendar), `0022` (Event page), and `0020` (`/events/*` to `/calendar` redirects) are merged to `main`.

## Read first

- `docs/specs/0020-vault-cleanup-redirects.md`
- `docs/specs/0021-calendar.md`
- `docs/specs/0022-event-page.md`
- `src/components/Navbar.astro`
- `src/pages/404.astro`
- `rbelby/site/{ru,be,en}/shell.json`
- `rbelby/site/{ru,be,en}/home.json`

## Do

1. Update `src/components/Navbar.astro` so the primary Brevets/Calendar navigation item links to `translatePath('/calendar')` while keeping `canonicalPath.startsWith('/events/')` active-state matching for `/events/[id]` event detail pages (`0022`).
2. Update Site Config in `rbelby/site/{ru,be,en}/shell.json` (`notice` Notice Bar link and `rideLinks` calendar entry) from `/events` to `/calendar`.
3. Update `src/pages/404.astro` `calendarHref` from `translatePath('/events')` to `translatePath('/calendar')` so the search form submits `/calendar?q=` instead of `/events?q=` and the primary CTA opens `/calendar`.
4. Audit and switch any remaining `/events` directory links in `src/components/club/*`, `src/components/home/*`, and `rbelby/site/{ru,be,en}/home.json` to `/calendar`.

## Don't

- Don't change `/events/{id}` detail links pointing to individual Brevet, Fest, or Flèche pages (`0022`).
- Don't remove `canonicalPath.startsWith('/events/')` active-state highlighting in `Navbar.astro`.

## Acceptance

- [ ] No navigation item, Site Config JSON (`shell.json`, `home.json`), `404` search/CTA, Club block, or Home block links to the `/events` directory root; `/events/{id}` detail links remain intact.
- [ ] `npm run format`, `npm run check`, and `npm run build` pass.

## Notes

- Keep in `status: draft` until specs `0021`, `0022`, and `0020` redirects are merged to `main`.
- Operator reminder: when PR #186 (`feat/0018-brevly-client-sample-data`) merges to `main`, retarget the base branches of PRs #187, #188, #189, and #190 to `main` if GitHub does not retarget them automatically.
