# Feature Spec: 0019 - Brand Theme, Common Blocks & Site Config

## 1. Context & Specification (The "What")

- **Goal:** Re-skin the site with the new rbel.by brand and build the blocks every page shares, with site-owned shell content in flat per-locale config files.
- **User Flow:** _Visitor:_ sees the new nav (Brevets · Clubs · Learn, BY/RU/EN, theme switch, Sign in) and footer on every page. _Editor:_ changes the notice bar or footer copy and links in `rbelby/site/`.
- **Design:** `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`):
  - `Brand tokens` (`LfG4S`): logo, colours (`rgINi`), typography (`jJb0A`). The `Logo · Rework (experiments)` row is not in scope.
  - `Blocks · Common` (`M4N0w`): every block below, `Interaction states` (`U781gt`), assembled `Inner page shell` (`mCFiA`).
  - `Edge: 404` (`p0Qir`).
  - `Decisions` (`jQluo`): the rules every block follows.
  - Shared components: `Button / Primary` (`v5XJq`), `Button / Secondary` (`xS46b`), `Brand / Wordmark` (`lkLrw`, the "Powered by Brevly" mark).
- **Affected Areas:** `astro.config.mjs`, `src/styles/global.css`, `src/config.ts`, `src/components/`, `src/layouts/`, `src/i18n/locales/`, `DESIGN.md`, `docs/CONSTITUTION.md`, `rbelby/site/`, `src/content.config.ts`, `package.json`.

## 2. Technical Plan (The "How" for this specific feature)

- **Tokens:** the design file's variables are the source.
  - Raw palette `rb-*`: pine #1B3F33, cornflower #014C9E, lime #CEEF79, sand #F1E8D9, mist #E5F0FF, ink #071A36, ink-muted #262626, rust #B05A2E. Logo plate green #1A7A4C is for the logo only.
  - Components use semantic tokens only: `surface-page`, `surface`, `surface-muted`, `surface-hover`, `border`, `border-strong`, `text`, `text-secondary`, `text-muted`, `text-subtle`, `brand-accent` (+ `-hover`, `-tint`, `-tint-border`), `brand-ink` (+ `-deep`), `brand-band`, `brand-highlight`, `brand-on-*`. Values come from the design variables.
  - Status tokens (`status-cancel`, `status-warn`, success, info) and distance colours (`dist-200` … `dist-1000`) are fixed system tokens.
  - Brevly-only variables (`ops-*`, `bg-zinc-*`, `text-zinc-*`, `cal-*`, `tier-*`, `env-*`, `zz-test`) are not ported.
- **Type & shape:** Overpass headings (often uppercase, with `heading-nudge`) and Montserrat body/UI text. Both are self-hosted through Astro's Fonts API (`fonts` in `astro.config.mjs`) with `latin` and `cyrillic` subsets and only the weights the design uses. Radii are 8/12/20 (`radius-s/m/l`) and 8/16/24 (`rb-radius-*`). Buttons are pill-shaped (`radius-button` = 100).
- **Interaction states:** one rule set, from `U781gt`. Hover is one step darker surface or accent. Focus (keyboard only) is a 3px outer ring in `brand-ink`, or `brand-highlight` on dark bands. Pressed is the hover colour plus a soft inner shadow. Disabled is 40% opacity with no hover. Motion is 150 ms ease-out, with no movement.
- **Icons:** Lucide, as in the design, via `@lucide/astro`. New blocks use only Lucide. The old `Icon.astro` and `griddy-icons` stay until the old pages are deleted in 0020.
- **Dark mode stays (operator decision, 2026-11-21):** the design is light-only (Decision 12), but the existing dark theme and switcher are kept. Dark values come from the design's `mode: dark` variables where they exist (surfaces, text, borders, `brand-ink`, `brand-on-ink`). Brand values without a dark variant are derived so contrast holds. It may look off until a dark design exists, which is a later spec.
- **Preline removed:** plain Tailwind and small vanilla scripts. The Constitution names Preline nowhere, but its styling rule gains "no UI kits".
- **Nav (operator decision, 2026-11-21):** the design block is `Nav · Guest` (`SldPJ`).
  - Items: Brevets (`/calendar`; `/events` until 0020) · Clubs · Learn. Journal stays out of the nav until spec 0027 ships, even though the design shows it.
  - BY · RU · EN switch, plus the theme switch.
  - The search icon stays out until spec 0028.
  - **Sign in** links to brevly.app's sign-in page. In v1 it is a plain link: there is no session read and no `Nav · Signed in` (Decision 07).
  - Mobile isn't designed: below `lg` the items collapse into a vanilla-JS menu that uses the same tokens.
- **Footer (operator decisions, 2026-11-21 & 2026-12-01):** the design block is `Footer` (`USshk`).
  - Brand blurb, socials (Telegram, Instagram, Strava).
  - Ride column: Calendar, Fests & permanents (`soon`), Clubs. Learn column: What is a brevet, Rules, FAQ, Journal (`soon`). About column: About us, email, Telegram chat.
  - Items for pages that don't exist yet (`Fests & permanents`, `Journal`) carry `"soon": true` with no `href` and render as non-clickable muted text plus a subtle `.on-dark` pill badge (`СКОРО` / `ХУТКА` / `SOON`).
  - Terms and Privacy go to Brevly's legal pages (Decision 11).
  - Support Brevly links to `tribute` in `rbelby/site/links.json`, and Powered by Brevly renders with the wordmark.
- **Notice Bar** (`RCk3a`): sits above the nav on every page. Controlled by `noticeEnabled` in `rbelby/site/links.json` (off by default) and `notice` in `rbelby/site/{ru,be,en}/shell.json` (plain text with at most one `[label](href)` link, validated in Zod; internal `/...` paths localized automatically). Dismissable, with dismissal remembered in `localStorage` keyed by a hash of the canonical `ru` text so dismissing once covers all locales, and hidden pre-paint via `<script is:inline>` to avoid layout shift.
- **Preview notice:** when `BREVLY_API_URL !== 'https://brevly.app/api'`, every page shows a fixed, non-dismissable Notice Bar (`bg-brand-ink-deep` with a subtle bottom border, localized in `src/i18n/locales/*.json`) stacked above any site notice. Until 0031 adds the env var, a missing variable counts as "not production".
- **Common blocks** (each a `.astro` component in `src/components/common/`, with props for the copy and no hardcoded text):
  - Page Header (`TNL1O`): sand band with optional breadcrumbs, uppercase title, optional lead and an optional right-hand action slot. Replaces the legacy `src/components/PageHeader.astro`.
  - Section Header (`ZDAR5`): optional eyebrow, title, optional "View all" link, and an optional right-hand slot.
  - Breadcrumbs (`Wkxfn`): auto-prepends localized `Home`; the last crumb is the current page; emits `BreadcrumbList` JSON-LD with absolute URLs (Constitution §3).
  - Pagination (`o2l4i`): URL-driven via `page`, `total`, and `buildHref(page)`; hidden when `total <= 1`; 7-slot ellipsis windowing when `total > 7`; omits `?page=1` on page 1.
  - CTA Band (`QT5d9`).
  - Data Notice (`HUlkO`): truthful localized default copy (no fake cached-snapshot timestamp, per ADR-0003) and a current-URL `"Try again"` reload link, overridable via props.
  - Empty State (`yHKxe`).
  - Distance Badge (`bRD6V`): `distance: number` → `${distance} KM` (`< 300 → dist-200`, `300 → dist-300`, `400 → dist-400`, `600 → dist-600`, `1000+ → dist-1000`), paired with dark-mode-safe foreground tokens.
  - Status Chip (`tbgYa`): 9 states (`open`, `soon`, `registered`, `cancelled`, `postponed`, `live`, `finished`, `otl`, `dnf`; no `full` per Decision 05).
  - Support Card (`j5k4VZ`) and Support Band (`NKpva`): voluntary donation to Brevly through Tribute. Platform pitch copy lives in `src/i18n/locales/*.json`; both buttons link directly to the plain `tribute` URL in `rbelby/site/links.json` (Tribute handles donation amounts inside Telegram, so `Support Card` omits the amount selector and uses zero client-side JS).
  - Buttons: Primary, Secondary and CTA-on-dark, with the states from `U781gt`.
- **Site config ([ADR-0004](../../adr/0004-flat-per-locale-site-config.md)):** flat JSON files (≤ 2 nesting levels) under `rbelby/site/`, validated with Zod in `src/content.config.ts`. `0019-03` adds `rbelby/site/links.json` (`noticeEnabled`, `email`, `chat`, `tribute`, `socials`) and `rbelby/site/{ru,be,en}/shell.json` (`notice`, `mission`, `rideTitle`/`rideLinks`, `learnTitle`/`learnLinks`, `aboutTitle`/`aboutLinks`, falling back to `ru`), and drops `SITE_LINKS` from `src/config.ts`. Page-specific config files (`flagships.json`, `clubs-why-join.json`, `home.json`, `why-people-ride.json`, `how-it-works.json`) are added by specs `0021`, `0023`, and `0024`.
- **404:** hero only (`p0Qir`): 404, title, text, an event search box that submits to the calendar, and "Open the calendar". The next-starts island comes in 0031.
- **UI strings** that aren't regional slot content (nav, footer legal/heading chrome, buttons, Support Brevly copy, Data Notice defaults, Preview Notice) live in `src/i18n/locales/{ru,be,en}.json`.

## 3. Execution Tasks (The "Checklist")

Tickets: `docs/tickets/0019-*.md`.

### Phase 1: Theme (0019-01)

- [x] Rewrite the `global.css` tokens and `DESIGN.md`; keep the dark variants working on the new tokens.
- [x] Self-host Overpass and Montserrat through the Fonts API; drop the Google Fonts links.
- [x] Radii, focus ring, motion; Button component with the design states.
- [x] Add `@lucide/astro`.

### Phase 2: Shell (0019-02)

- [x] Layout shell, Nav and Footer per design, with the mobile menu and theme switch.
- [x] Remove Preline (package, imports, scripts, `hs-*` markup); update `docs/CONSTITUTION.md`.

### Phase 3: Common blocks & site config (0019-03)

- [x] `rbelby/site/links.json` and `rbelby/site/{ru,be,en}/shell.json` collections and Zod schemas; wire Footer to them and drop `SITE_LINKS` from `src/config.ts`.
- [x] Notice Bar (from `rbelby/site/`) and the preview notice bar.
- [x] Page Header, Section Header, Breadcrumbs, Pagination, CTA Band, Data Notice, Empty State, Distance Badge, Status Chip, Support Card, Support Band, plus `/dev/blocks` (`noindex`, excluded from sitemap).

### Phase 4: 404 (0019-04)

- [x] 404 page: hero only.
- [x] `npm run check` and `npm run build` pass.

## 4. Drafts & Notes (Living Document)

- Blocked by: 0017 (done). Doesn't need the API: the 404's next-starts island moved to 0031.
- Until 0020 ships, the nav's Brevets item links to the current `/events` pages, and the old pages keep working on the new tokens: they may look rough, since they are deleted in 0020.
- Design mismatches settled with the operator on 2026-11-21: no Journal or search in the nav, a Sign in link only (no signed-in nav), dark mode kept.
- Grilling decisions settled with the operator on 2026-12-01 (and synced to `design/rbelby.pen`): flat ≤2-level per-locale files in `rbelby/site/` ([ADR-0004](../../adr/0004-flat-per-locale-site-config.md)); unbuilt Footer items (`Fests & permanents`, `Journal`) shown as muted text with a `SOON` pill badge instead of hidden; `Support Card` omits the USD amount picker because Tribute handles donation amounts inside Telegram; `Status Chip` omits `full` (Decision 05) and keeps 9 states; `Data Notice` omits fake cached timestamps (ADR-0003).
- Dark mode design is a later spec.
