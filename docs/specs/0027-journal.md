# Feature Spec: 0027 - Journal (Community Publication on EmDash + Brevly API)

## 1. Context & Specification (The "What")

- **Goal:** Empower the Belarusian cycling community (randonneurs, organizers, route creators) to publish ride reports, route guides, interviews, and gear tests directly on `rbel.by`, fostering a local community hub without friction from external tools (Notion, Google Docs, Telegram notes) or developer-facing Git workflows.
- **Timing:** **Postponed until post-winter community ride reports, route guides, and photography are available.** EmDash CMS infrastructure ([0043](./0043-emdash-cms-foundation.md)) and temporary external directory management ([0044](./0044-emdash-external-directory.md)) ship first; Journal builds on that foundation when seasonal material is ready.
- **User Flows:**
  - **Reader:** Opens `/journal` → browses featured stories and community voices → reads an article with rich photo galleries → sees an interactive Brevly Event/Route badge → taps through to event registration or homologated results on `brevly.app`.
  - **Contributor (Cyclist/Author):** Signs into `/_emdash/admin` (Passkey or approved OAuth) → drafts a ride report with photos uploaded to Cloudflare R2 → selects a related Brevly Event (`brevlyEventId`) → submits for editorial review.
  - **Editor (Curators):** Reviews drafts in `/_emdash/admin` → polishes formatting and Belarusian typography (optionally assisted by an AI agent via `/_emdash/api/mcp`) → publishes the article.
- **Design:** `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `Journal` (`dQ6xn`), `Article` (`qKIKx`); blocks:
  - `Journal / Featured`
  - `Journal / Voices`
  - `Journal / Article Card`
  - `Article / Cover & Header`
  - `Article / Body`
  - `Article / On This Page`
  - `Article / Linked Brevly Event Widget`
  - `Article / Author Card`
- **Affected Areas:**
  - `docs/specs/0027-journal.md`
  - `src/pages/journal/index.astro`, `src/pages/journal/[slug].astro` (+ localized `/be/journal/*`, `/en/journal/*`)
  - `src/components/journal/`
  - `src/components/search/` (`STORIES` tab from spec [0028](./done/0028-search.done.md))
  - `src/pages/sitemap-live.xml.ts` (from spec [0033](./done/0033-seo-opengraph-structured-data.done.md))
  - EmDash `articles` / byline schema definitions (D1 + R2 runtime provided by spec [0043](./0043-emdash-cms-foundation.md))

---

## 2. Technical Plan (The "How")

### 2.1 Architecture: EmDash Collections + Live Brevly API

Spec [0043](./0043-emdash-cms-foundation.md) provides the EmDash CMS runtime on Cloudflare Workers (D1 database, R2 media bucket, `/_emdash/admin`, `/_emdash/api/mcp`, and 5-tier RBAC). Journal adds the editorial collections and public `.astro` presentation layer:

1. **Brevly Public API (`brevly.public.v1`):** Serves live event facts, routes, startlists, and official ACP homologated results via `src/lib/brevly/` (already cached at the Worker edge per [ADR-0005](../adr/0005-external-directory-supplement-and-rpc-cache.md)).
2. **EmDash CMS on Cloudflare (D1 + R2):** Stores `articles` (Portable Text JSON body, cover media, tags, locale, optional `brevlyEventId` / `brevlyRouteId`) and author bylines, queried server-side via `getEmDashCollection()` and `getEmDashEntry()`.

### 2.2 Public Rendering & Zero Client JS

- **Listings (`/journal`) & Articles (`/journal/[slug]`):** Server-rendered `.astro` pages on Cloudflare Workers using EmDash cache hints (`Astro.cache.set(cacheHint)` / `Cache-Control`).
- **Portable Text Rendering:** Render article bodies with `astro-portabletext` mapped strictly to `.astro` components styled with semantic `DESIGN.md` tokens (`scripts/check-tokens.mjs`) — zero React or CMS client bundles shipped on public `/journal` routes.
- **Linked Brevly Widget:** When `brevlyEventId` is present, Astro fetches live event facts (`getEvent`) server-side via `createBrevlyClient()`. If the Brevly API is temporarily degraded, the article renders seamlessly with a graceful fallback or `Data Notice` per Constitution §I.5.
- **Search & SEO:** Unlock the `STORIES` scope/tab in `/search` ([0028](./done/0028-search.done.md)), emit `Article` / `BlogPosting` JSON-LD and OpenGraph metadata, and include published article URLs in `src/pages/sitemap-live.xml.ts` ([0033](./done/0033-seo-opengraph-structured-data.done.md)).

### 2.3 Localization (i18n) Strategy

- Per Constitution §I.2, UI layout chrome (navigation, labels, dates, reading time) is strictly localized across `ru`, `be`, and `en` via `src/i18n/locales/`.
- **User-Generated Stories:** Community ride reports stay in their native authored language (e.g., Belarusian or Russian) without forced machine translation.

---

## 3. Execution Tasks (The "Checklist")

### Phase 1: Journal Schema & Media Pipeline

- [ ] Define the EmDash `articles` collection (Portable Text body, excerpt, cover image, locale, tags, optional `brevlyEventId` / `brevlyRouteId`, drafts/revisions/SEO) and author byline fields on top of [0043](./0043-emdash-cms-foundation.md).
- [ ] Implement runtime R2 photo delivery and resizing/size-limit safeguards for rider camera uploads.
- [ ] Build Portable Text `.astro` block components (prose typography, headings for `On This Page`, responsive image figures/galleries, callouts) compliant with `DESIGN.md` semantic tokens.

### Phase 2: Frontend Pages & Blocks (`src/pages/journal`, `src/components/journal`)

- [ ] Build `/journal` index page (+ `/be/journal`, `/en/journal`) matching `design/rbelby.pen` (`dQ6xn`):
  - [ ] `Journal / Featured` hero block.
  - [ ] `Journal / Voices` community columnists block.
  - [ ] `Journal / Article Card` with tags and reading time.
- [ ] Build `/journal/[slug]` detail page (+ `/be/journal/[slug]`, `/en/journal/[slug]`) matching `qKIKx`:
  - [ ] `Article / Cover & Header`, `Article / Body`, and `Article / On This Page` anchor navigation.
  - [ ] `Article / Linked Brevly Event Widget` (live brevet facts: distance, date, registration/results link, graceful fallback).
  - [ ] `Article / Author Card` with rider profile and bio.

### Phase 3: Search, SEO & Editorial Workflow

- [ ] Integrate published Journal articles into `/search` (`STORIES` tab, [0028](./done/0028-search.done.md)) and `src/pages/sitemap-live.xml.ts` ([0033](./done/0033-seo-opengraph-structured-data.done.md)), plus `Article` / `BlogPosting` JSON-LD and OpenGraph tags.
- [ ] Validate `Contributor` draft submission → `Editor` review/publish workflow and EmDash `/_emdash/api/mcp` proofreading workflow.
- [ ] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.

---

## 4. Drafts & Notes (Living Document)

- `Depends on:` [0019](./done/0019-brand-theme-common-blocks.done.md), [0028](./done/0028-search.done.md), [0033](./done/0033-seo-opengraph-structured-data.done.md), [0043](./0043-emdash-cms-foundation.md).
- **Status:** Postponed until post-winter community ride reports and photo material are ready.
- **RBAC Note:** EmDash `1.7` ships native 5-tier RBAC (`Contributor` can create/edit only their own drafts and upload media; `Editor` publishes across all authors), resolving the baseline isolation question.

### Topics for the Grilling Session (`/grill-me`)

Before implementation begins, grill these decisions:

1. **Contributor Login & Onboarding UX:** Passkeys + Google OAuth + outbound email provider for invite and magic-link delivery to community writers.
2. **Runtime R2 Image Optimization:** Cloudflare Image Transformations (`/cdn-cgi/image/...`) on read vs client/upload resize for 8–12 MB phone camera photos (`imageService: 'compile'` in `astro.config.mjs` is build-time only).
3. **Author ↔ Brevly Rider Linking:** Whether Journal author profiles store an optional Brevly rider ID linking to `/riders/{id}` ([0026](./done/0026-results-riders.done.md)).
4. **Cross-Locale Feed & SEO Rules:** Whether `/journal`, `/be/journal`, and `/en/journal` list all stories regardless of authored language (with a language tag) or filter strictly by locale, plus canonical/hreflang behavior.
5. **Data Portability / Fallback:** Maintaining a `d1-to-markdown` export script so all D1 articles can be exported cleanly back to Markdown if ever needed.
