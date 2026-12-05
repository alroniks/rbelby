# Feature Spec: 0043 - EmDash CMS Foundation

## 1. Context & Specification (The "What")

- **Goal:** Integrate EmDash CMS (`emdash` + `@emdash-cms/cloudflare`) into `rbel.by` on Cloudflare Workers (`D1` + `R2`) so editors—and later community contributors—can manage dynamic content via `/_emdash/admin` and `/_emdash/api/mcp` without Git edits or Worker rebuilds, while keeping all public routes 100% `.astro` + vanilla JS.
- **User Flow:**
  - _Editor / Admin:_ Signs into `/_emdash/admin` (Passkey, approved OAuth, or Cloudflare Access), manages schemas, content, and media in Cloudflare D1 and R2, or uses scoped Bearer tokens with `/_emdash/api/mcp` and the `emdash` CLI.
  - _Visitor:_ Receives fast server-rendered `.astro` HTML with zero React or CMS JavaScript bundles on public routes.
  - _Developer:_ Runs `npm run dev` (`BREVLY_FIXTURES=1`), `npm run check`, `npm run tests`, and `npm run build` on a fresh clone without production credentials.
- **Design:** No public UI changes (`/_emdash/admin` uses EmDash's built-in admin app; `design/rbelby.pen` frame `rbel.by · Public Site` (`iexz1`) is untouched).
- **Affected Areas:** `docs/adr/0007-emdash-cms-editorial-persistence.md` (new when implemented), `docs/CONSTITUTION.md`, `AGENTS.md`, `package.json`, `astro.config.mjs`, `wrangler.jsonc`, `src/worker.ts` (new), `src/pages/robots.txt.ts`, `.github/workflows/deploy-preview.yml`, `.github/workflows/deploy-production.yml`.

---

## 2. Technical Plan (The "How" for this specific feature)

### Governance & Constitutional Boundary (`ADR-0007`)

- Author `ADR-0007` refining [ADR-0003](../adr/0003-live-data-from-brevly.md) and amending [`docs/CONSTITUTION.md`](../CONSTITUTION.md) §I.1 and §I.4:
  1. `@astrojs/react`, `react`, and `react-dom` are allowed **exclusively** as peer dependencies required by EmDash's `/_emdash/admin` SPA. Writing `.tsx`/`.jsx` files or mounting React islands on public pages remains forbidden, enforced by an automated repo check script alongside `scripts/check-tokens.mjs`.
  2. Dynamic collections managed in EmDash live in Cloudflare D1 + R2, while Learn guides (`rbelby/learn/`) and localized Site Config (`rbelby/site/`) stay in Git unless explicitly migrated later.

### Astro & Worker Runtime (`astro.config.mjs`, `src/worker.ts`)

- Configure `output: 'server'` and `@astrojs/cloudflare` (`imageService: 'compile'`, `sessionKVBindingName: 'KV'`) in `astro.config.mjs` (preserving `export const prerender = true` on `/learn/*` and `/dev/blocks`), add `react()` and `emdash({ database: d1({ binding: 'DB', session: 'auto', coalesce: true }), storage: r2({ binding: 'MEDIA' }) })`, and omit `sandboxRunner` / Dynamic Worker Loader bindings unless sandboxed plugins are needed.
- Point `wrangler.jsonc` `"main"` to `./src/worker.ts` wrapping `@emdash-cms/cloudflare/worker` (`EmDashWorker`, `EmDashRoom`, `EmDashRoomSite`, `PluginBridge`).
- Verify compatibility of `emdash@1.7+` with `astro@^7.4`, `@astrojs/cloudflare@^14.4`, and `wrangler.jsonc`'s `global_fetch_strictly_public` compatibility flag.

### Cloudflare Bindings, SEO Exclusions & CI/CD

- Provision separate D1 (`DB`: `rd-store` / `rd-store-dev`), KV (`KV`: `rd-cache` / `rd-cache-dev`), and R2 (`MEDIA`: `rd-media` / `rd-media-dev`) resources for production (`ws-rbelby` / `rbel.by`) and preview (`ws-rbelby-dev` / `dev.rbel.by`) in `wrangler.jsonc`, plus `triggers.crons` for scheduled publishing and maintenance.
- Disallow `/_emdash/` in `src/pages/robots.txt.ts` and exclude `/_emdash` from sitemap generation in `astro.config.mjs`.
- Update `.github/workflows/deploy-preview.yml` and `.github/workflows/deploy-production.yml` to apply D1 schema/migrations safely on deploy, and ensure `npm run dev` (`BREVLY_FIXTURES=1`) works cleanly with local Wrangler D1/R2 state.

### Authentication & RBAC

- Use EmDash's passkey-first auth and built-in 5-tier RBAC (`Subscriber`, `Contributor`, `Author`, `Editor`, `Admin`).
- Start with `Admin` / `Editor` invite links (and/or Cloudflare Access); outbound email transport for automated invite/magic-link delivery can wait until community `Contributor` onboarding in spec [0027](./0027-journal.md) unless configured up front.

---

## 3. Execution Tasks (The "Checklist")

### Phase 1: Spike & Governance

- [x] Author `docs/adr/0007-emdash-cms-editorial-persistence.md` and update `docs/CONSTITUTION.md` + `AGENTS.md` to permit `@astrojs/react` strictly for `/_emdash/admin`.
- [x] Add a repo guard script (wired into `npm run check`) that rejects `.tsx`/`.jsx` files and React imports in `src/` outside EmDash integration config.
- [x] Run an isolated compatibility spike installing `emdash`, `@emdash-cms/cloudflare`, `@astrojs/react`, `react`, and `react-dom` against `astro@^7.4` and `@astrojs/cloudflare@^14.4`; verify `npm run build`, local Wrangler D1/R2, `/_emdash/admin`, and `Contributor` visibility/RBAC behavior.

### Phase 2: Worker, Bindings & CI/CD

- [ ] Provision Cloudflare D1, KV, and R2 resources (`rd-store`, `rd-cache`, `rd-media` for `ws-rbelby` and `rd-store-dev`, `rd-cache-dev`, `rd-media-dev` for `ws-rbelby-dev`) and configure `wrangler.jsonc` (`DB`, `KV`, `MEDIA`, `triggers.crons`, `"main": "./src/worker.ts"`).
- [x] Create `src/worker.ts` wrapping `@emdash-cms/cloudflare/worker` and configure `astro.config.mjs` (`output: 'server'`, `react()`, `emdash(...)`, sitemap exclusion for `/_emdash`).
- [x] Disallow `/_emdash/` in `src/pages/robots.txt.ts`.
- [ ] Update `.github/workflows/deploy-preview.yml` and `.github/workflows/deploy-production.yml` to apply D1 schema/migrations safely on deploy and confirm `npm run dev` (`BREVLY_FIXTURES=1`) works without remote secrets.
- [x] `npm run format`, `npm run check`, `npm run tests`, and `npm run build` pass.

---

## 4. Drafts & Notes (Living Document)

- Scheduled for the next improvement wave after launching `rbel.by` in its current state and completing active Brevly work.
- Open grilling topics before building (`/grill-me`):
  1. D1, KV, and R2 resource naming conventions (`rd-store`, `rd-cache`, `rd-media` and `*-dev`; Worker stays `ws-rbelby` / `ws-rbelby-dev`).
  2. Initial authentication setup for admins/editors (Passkeys + manual invite links vs Google/GitHub OAuth vs Cloudflare Access).
  3. Outbound email provider timing (deferred to `0027` vs configured in `0043`).
  4. Keeping `EmDashRoom` live co-editing Durable Objects disabled initially unless collaborative editing is needed.
