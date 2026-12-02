---
id: 0031-03
spec: 0031
title: Keep preview mode banner visible on production until official launch
status: ready
depends_on: []
scope:
  - rbelby/site/links.json
  - src/content.config.ts
  - src/layouts/Layout.astro
  - README.md
---

# 0031-03: Keep preview mode banner visible on production until official launch

## Goal

Keep the localized non-dismissable preview `NoticeBar` (`t('notice.preview')` — `"Режим предпросмотра — на сайте показаны тестовые данные, а не официальные данные региона."` in RU, plus BE and EN) visible on **both** `rbel.by` and `dev.rbel.by` (across prerendered and on-demand SSR pages) while preparing the site, controlled by a single flag in `rbelby/site/links.json` that can be flipped off at official 2027 launch without losing automatic preview banners on `dev.rbel.by` or fixture builds.

## Read first

- `docs/specs/done/0031-live-api-runtime-deploy.done.md`
- `docs/specs/README.md`
- `rbelby/site/links.json`
- `src/content.config.ts`
- `src/layouts/Layout.astro`
- `src/components/common/NoticeBar.astro`
- `src/lib/brevly/client.ts`

## Do

1. Update `siteLinksSchema` in `src/content.config.ts` to add `previewMode: z.boolean()`, and set `"previewMode": true` in `rbelby/site/links.json` alongside `"noticeEnabled": false`.
2. In `src/layouts/Layout.astro`, resolve `apiUrl` with runtime `process.env.BREVLY_API_URL` prioritized over build-time `import.meta.env.BREVLY_API_URL` (matching `src/lib/brevly/client.ts`), detect fixture mode (`process.env?.BREVLY_FIXTURES === '1'` or `import.meta.env.BREVLY_FIXTURES === '1'`), and compute `const showPreviewNotice = links.previewMode || isFixtures || apiUrl !== BREVLY_PROD_API_URL;`.
   - While `links.previewMode` is `true`, both prerendered HTML and SSR responses render `<NoticeBar variant="preview" notice={t('notice.preview')} dismissible={false} />` on `rbel.by` and `dev.rbel.by`.
   - Once `"previewMode"` is switched to `false`, `rbel.by` (`https://brevly.app/api`) hides the preview banner while `dev.rbel.by` (`https://dev.brevly.app/api`) and fixture builds continue showing it automatically.
3. Document `"previewMode"` in `README.md` under Site Config / Launch checklist so the operator flips `"previewMode": false` in `rbelby/site/links.json` when official 2027 regional data launches on Brevly production.

## Don't

- Don't change `NoticeBar.astro`'s styling, dismissibility (`dismissible={false}`), or `src/i18n/locales/*.json` copy unless needed.
- Don't reuse deleted ticket id `0031-02`.

## Acceptance

- [ ] With `"previewMode": true`, both `rbel.by` and `dev.rbel.by` render the non-dismissable preview banner across prerendered and SSR pages in RU/BE/EN.
- [ ] With `"previewMode": false`, `dev.rbel.by` (`https://dev.brevly.app/api`) and `BREVLY_FIXTURES=1` still render the preview banner while production (`https://brevly.app/api`) hides it.
- [ ] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.

## Notes

- Why `rbel.by` lost the banner previously: `Layout.astro` showed the preview banner only when `apiUrl !== BREVLY_PROD_API_URL`, so once PR `#192` switched production to `https://brevly.app/api`, the banner vanished even though test events are still displayed prior to the official 2027 calendar launch.
- Checking `process.env.BREVLY_API_URL` before `import.meta.env.BREVLY_API_URL` also ensures prerendered pages built in CI without `BREVLY_API_URL` overridden respect `wrangler` runtime vars (`dev.rbel.by`).
