---
id: 0031-02
spec: 0031
title: Workers cutover deploy, Node version, and spec link guardrails
status: draft
depends_on: []
scope:
  - .node-version
  - .nvmrc
  - docs/specs/0031-live-api-runtime-deploy.md
  - .github/workflows/deploy-production.yml
---

# 0031-02: Workers cutover deploy, Node version, and spec link guardrails

## Goal

Deployment, Node runtime version, and documentation link guardrails surfaced during Specs `0018` and `0024` are resolved ahead of or alongside Spec `0031`.

## Read first

- `docs/specs/0031-live-api-runtime-deploy.md`
- `.github/workflows/deploy-production.yml`
- `.github/workflows/ci.yml`
- `.node-version` and `.nvmrc`
- `package.json`

## Do

1. **Cloudflare Pages vs Workers output path**: `@astrojs/node` standalone mode emits static assets to `dist/client/` instead of `dist/`. Ensure Cloudflare Pages production deploy (`.github/workflows/deploy-production.yml`) is not triggered (or guard/retire it) before Spec `0031` switches to `@astrojs/cloudflare` + `wrangler deploy` and retires Cloudflare Pages.
2. **Stale `0018` link in `0031` spec**: Update `./0018-brevly-client-sample-data.md` in `docs/specs/0031-live-api-runtime-deploy.md` to `./done/0018-brevly-client-sample-data.done.md` once PR #186 merges.
3. **`.node-version` / `.nvmrc` minimum**: Astro `7.4.13` requires Node `>=22.23.4` (rejects older `22.15.0`, whereas `.node-version` and `.nvmrc` currently contain bare `22`). Decide with the operator whether to pin `.node-version` and `.nvmrc` to `22.23.4` or `24` LTS, then update both files consistently.

## Don't

- Don't publish a GitHub release or manually run `deploy-production.yml` (`CLOUDFLARE_DEPLOY_HOOK`) while `main` builds with `@astrojs/node` standalone (`dist/client/`).

## Acceptance

- [ ] `.github/workflows/deploy-production.yml` cannot trigger a broken Cloudflare Pages deploy from `dist/` and is replaced by the `0031` Workers workflow (`wrangler deploy` on release, `wrangler versions upload --preview-alias dev` on `main`).
- [ ] `docs/specs/0031-live-api-runtime-deploy.md` points to `./done/0018-brevly-client-sample-data.done.md`.
- [ ] `.node-version` and `.nvmrc` are pinned to the agreed Node version (`22.23.4` or `24` LTS) and pass CI.
- [ ] `npm run format`, `npm run check`, and `npm run build` pass.

## Notes

- Surfaced during Wave 2 implementation of Specs `0018` and `0024`.
- Keep in `status: draft` until PR #186 merges and the operator confirms whether to pin Node `22.23.4` or `24` LTS.
