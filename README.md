# Randonneurs Belarus Website

https://rbel.by

Welcome to the source repository for the official website of Randonneurs Belarus!

The site is built with **Astro** and **Tailwind CSS 4**. Brevets, clubs, results and riders come live from [Brevly](https://brevly.app), where Belarusian clubs run their events; rbel.by is the region's public home for that data. Learn pages and site settings live in this repository as Markdown/JSON (managed via **Obsidian**).

## 🚀 The Vision

A "ready, alive website" with no rebuild lag: an organizer saves an event in Brevly and it shows on rbel.by right away. Registration and rider accounts stay on Brevly; rbel.by adds the region's own story, rules and guides. See [ADR-0003](docs/adr/0003-live-data-from-brevly.md).

---

## ✍️ For Content Editors & Authors

- **Events and clubs**: edited by club organizers in Brevly (`brevly.app/dash`), not here.
- **Learn pages and site settings**: Markdown/JSON in the `rbelby/` folder. Clone the repository, open `rbelby` as an [Obsidian](https://obsidian.md/) vault, edit, and open a pull request. Translations are separate files in the repo (`rbelby/learn/{be,en}/`, `src/i18n/locales/`), edited by pull request.

---

## 💻 For Developers & AI Agents

Pages are prerendered by default; live data renders on demand on Cloudflare Workers. If you want to contribute code, please read our **[CONTRIBUTING.md](CONTRIBUTING.md)** guide.

**Tech Stack Summary**: Astro 7.x on Cloudflare Workers, Tailwind CSS 4, vanilla JS, Brevly public API (ConnectRPC), and a flat-file vault (`rbelby/`).

### 🛑 Strict Architectural Rules

- **No React/Vue/Svelte**: The project relies exclusively on `.astro` components. Interactivity must use Vanilla JS.
- **Content as Data**: Do not hardcode content into components. Live data only through `src/lib/brevly/`.
- **Single Source of Truth**: Read our **[Constitution](docs/CONSTITUTION.md)** for the absolute architectural rules.

### Resources

- 🤖 **AI Instructions**: [`AGENTS.md`](AGENTS.md)
- 🤝 **Contributing & Workflow**: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- 🏗️ **Architecture Rules**: [`docs/CONSTITUTION.md`](docs/CONSTITUTION.md)
- 🗺️ **Specs & Milestones**: [`docs/specs/README.md`](docs/specs/README.md)
- 🔁 **Workflow**: [`docs/agents/workflow.md`](docs/agents/workflow.md)

### Deployment

The site runs on Cloudflare Workers (`ws-rbelby` for production and `env.dev` → `ws-rbelby-dev` for dev preview in `wrangler.jsonc`) with Static Assets and `workers_dev` / `preview_urls` disabled:

- **Merge to `main`** (`.github/workflows/deploy-preview.yml`) → `CLOUDFLARE_ENV=dev npm run build` + `CLOUDFLARE_ENV=dev npx wrangler deploy --var BREVLY_API_URL:https://dev.brevly.app/api` → **`https://dev.rbel.by`**, reading test data from `dev.brevly.app`. A manual `workflow_dispatch` trigger lets you point `dev.rbel.by` at the production API (`https://brevly.app/api`) when verifying production data safely.
- **Published release** (`.github/workflows/release.yml` → `.github/workflows/deploy-production.yml`) → `npx wrangler deploy --var BREVLY_API_URL:https://brevly.app/api` → **`https://rbel.by`**, reading live data from `brevly.app`.

The Brevly API endpoint is configured with `BREVLY_API_URL` (defaulting to `https://brevly.app/api`; local `npm run dev` sets `BREVLY_FIXTURES=1` so offline sample data continues to win unless disabled). Smoke test live endpoints with `node scripts/brevly-smoke.mjs [api-url]`.

#### Required Secrets & Dashboard Setup

- **GitHub Actions secrets:** set `CLOUDFLARE_API_TOKEN` (from the **"Edit Cloudflare Workers"** template on **Account API Tokens** / **My Profile → API Tokens**, scoped to the `ALRN Tech` account and `rbel.by` zone) and `CLOUDFLARE_ACCOUNT_ID` in repository secrets before running CI deploys.
- **Cloudflare Access on `dev.rbel.by`:** Custom domains are public by default unless protected. Enable Cloudflare Access on **`dev.rbel.by`** in the Cloudflare Zero Trust dashboard while keeping `rbel.by` public.
- **Custom domain cutover from Pages (`ws-rbelby-old`):** remove the `rbel.by` custom domain from the legacy `ws-rbelby-old` Pages project (and any leftover `rbel.by` `CNAME` record in DNS), run `npx wrangler deploy`, purge cache for `rbel.by`, verify `https://rbel.by` serves from the `ws-rbelby` Worker, then retire/delete `ws-rbelby-old`.

#### Site Config & Launch Checklist

- **Preview Notice (`rbelby/site/links.json`):** `"previewMode": true` keeps the non-dismissable Preview Notice visible across both `rbel.by` and `dev.rbel.by` (prerendered and on-demand pages) while test data is shown ahead of the season. When official 2027 regional data launches on Brevly production, set `"previewMode": false` in `rbelby/site/links.json` and publish a release — `rbel.by` (`https://brevly.app/api`) will hide the Preview Notice, while `dev.rbel.by` (`https://dev.brevly.app/api`) and `BREVLY_FIXTURES=1` builds continue showing it automatically.

---

_Developed with ❤️ and AI coding agents._
