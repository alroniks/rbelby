---
id: 0022-03
spec: 0022
title: Implement client-side Story and PNG poster download in ShareCard
status: draft
depends_on: [0022-02]
scope:
  - src/components/event/ShareCard.astro
  - src/i18n/locales/*.json
---

# 0022-03: Implement client-side Story and PNG poster download in ShareCard

## Goal

Enable the `Story` and `Save image` buttons in `ShareCard.astro` using a self-contained client-side `<canvas>` poster generator (zero Brevly backend dependency).

## Read first

- `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `Block / Event / Share Card` (`S9Inr`).
- `src/components/event/ShareCard.astro`

## Do

1. Build a small vanilla JS `<canvas>` renderer (`1080×1920` Story poster) using the event title, formatted date window, distances, club name, `rbel.by` branding, and the site's loaded fonts.
2. Wire `Save image` to download a PNG blob cleanly and `Story` to share via `navigator.share({ files })` when supported (falling back to PNG download on desktop).
3. Remove disabled states, opacity dimming, and the `"coming soon"` caption from `ShareCard.astro` and update `S9Inr` in `design/rbelby.pen`.

## Don't

- Do not introduce external image-rendering libraries or server-side Canvas dependencies.

## Acceptance

- [ ] Both `Story` and `Save image` produce a crisp `1080×1920` PNG poster in `ru`/`be`/`en` with zero broken glyphs or console errors.
- [ ] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.
