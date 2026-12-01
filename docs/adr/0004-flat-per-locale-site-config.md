---
type: ADR
id: '0004'
title: 'Store site config as flat per-locale JSON files under rbelby/site/'
status: active
date: 2026-12-01
---

## Context

[ADR-0003](./0003-live-data-from-brevly.md) placed all regional site config (notice bar, footer, homepage blocks, why-join copy, flagship slider, community channels, and the Tribute link) in a single `rbelby/site.json` file. Combining every section and three languages (`ru`, `be`, `en`) inside one JSON file forces three to four levels of nesting, makes copying a language error-prone, and couples unrelated page specs (`0019`, `0021`, `0023`, `0024`) to one shared schema up front.

## Decision

**Regional site config lives in `rbelby/site/` as small JSON files at most two nesting levels deep: shared non-translatable links and toggles in `rbelby/site/links.json`, and per-locale copy in `rbelby/site/{ru,be,en}/<section>.json` (falling back to `ru`).**

1. **Two-level ceiling.** No JSON file in `rbelby/site/` goes deeper than two levels (top-level primitives, flat objects, or arrays of flat objects). Any section requiring deeper structure becomes its own `<section>.json` file.
2. **Folder per locale.** Each locale has its own folder (`rbelby/site/ru/`, `rbelby/site/be/`, `rbelby/site/en/`), mirroring `rbelby/learn/{be,en}/`. Adding a language is copying `ru/` and translating its files; missing locale files fall back to `ru/`.
3. **Owned per feature.** Each feature spec adds and validates only the `<section>.json` file its blocks read (`shell.json` in `0019`, `flagships.json` in `0021`, `clubs-why-join.json` in `0023`, `home.json`, `why-people-ride.json`, and `how-it-works.json` in `0024`).

## Options considered

- **Flat per-locale files in `rbelby/site/`** (chosen): shallow files (≤ 2 levels), trivial to copy for a new language, no cross-spec schema collisions.
- **Single `rbelby/site.json` with top-level locale keys**: 4+ levels deep and couples every page spec's copy into one file.
- **Single `rbelby/site.json` with inline `{ ru, be, en }` leaf objects**: avoids URL duplication across locales, but scatters each language across leaf nodes and keeps one large coupled file.

## Consequences

- `rbelby/site.json` is replaced by `rbelby/site/links.json` and `rbelby/site/{ru,be,en}/*.json`, validated with Zod in `src/content.config.ts`.
- Adding a new section or locale never touches unrelated config files.
