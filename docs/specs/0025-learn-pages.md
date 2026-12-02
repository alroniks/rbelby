# Feature Spec: 0025 - Learn Pages

## 1. Context & Specification (The "What")

- **Goal:** The region's evergreen pages as plain markdown under `/learn`, replacing the hardcoded About, Rules and FAQ pages.
- **User Flow:** _Visitor:_ opens `/learn` → opens What is a brevet (or Rules / Awards / FAQ / About us) → follows the sidebar On This Page ToC → explores "More in Learn" or taps "Join the chat" CTA.
- **Design:** `design/rbelby.pen`, frame `rbel.by · Public Site` (`iexz1`) — `Learn` (`scNPL`), `Learn · What is a brevet` (`GSqXy`), `Learn · Rules` (`jG68h`), `Learn · Awards & Super Randonneur` (`VnS6W`), `Learn · FAQ` (`E0o1N0`), `Learn · About us` (`Ji21u`); Markdown styles in `Blocks · Journal & Learn` (`xfAzp`).
- **Affected Areas:** `rbelby/learn/`, `rbelby/site/{ru,be,en}/{learn,shell,flagships}.json`, `src/content.config.ts`, `src/pages/learn/` (+ `/be/learn/`, `/en/learn/`), `src/components/learn/`, `src/components/Navbar.astro`.

## 2. Technical Plan (The "How" for this specific feature)

- **Content & Frontmatter:** `rbelby/learn/<slug>.md` in Russian (default) and `rbelby/learn/{be,en}/<slug>.md`, edited directly in the repo (agent-assisted translations in the same PR). Frontmatter fields: `title`, `description`, `order` (1–5), `icon` (Lucide icon name).
  1. `what-is-a-brevet` (`compass`) — What is a brevet
  2. `rules` (`scroll-text`) — Rules
  3. `awards` (`award`) — Awards & Super Randonneur
  4. `faq` (`life-buoy`) — FAQ
  5. `about` (`heart`) — About us
- **Hub Editorial Config:** Lead copy and bottom `CtaBand` (`QT5d9`, `"Still have a question?"` → Telegram chat) stored in flat per-locale `rbelby/site/{ru,be,en}/learn.json` per [ADR-0004](../adr/0004-flat-per-locale-site-config.md).
- **Rendering:** Fully prerendered across all 3 locales (`ru`, `/be`, `/en`), falling back to RU if a translation is missing.
- **Layout & Blocks (page canvas `bg-surface` `#FFFFFF` on both hub and detail):**
  - `/learn` (`scNPL`): `PageHeader` (`bg-brand-band`, breadcrumb `Learn`, `lead` from `learn.json`) → 3-column card grid (`bg-surface-muted` `rounded-lg` `p-7`, `44px` circular `bg-surface` icon badge with `20px` `text-brand-accent` Lucide icon, Overpass `22px` ExtraBold title, Montserrat `14px` description, bottom `"READ"` + `ArrowRight` link; 3 cards on row 1, 2 on row 2) → bottom `CtaBand` (`QT5d9`).
  - `/learn/[slug]` (`GSqXy`..`Ji21u`): `PageHeader` (`bg-brand-band`, breadcrumbs `Learn / <Title>`, `lead: description`) → 2-column body (`minmax(0, 760px)` prose column + `300px` sticky right sidebar, `gap-16`).
  - **Sidebar:** `On This Page` (`cEC9q`) generated from `H2` headings (`text-brand-accent font-semibold` active item, `text-text-secondary` others; omits Article's `Share` row `TW2pL`), followed by `More in Learn` (`hLba8`, `bg-surface-muted` `rounded-md` `p-5` listing the other 4 pages in `order`), and `SupportCard` (`src/components/common/SupportCard.astro`, `x0uI8`) rendered below `More in Learn` on `/learn/about` (`Ji21u` `pG9cR`).
  - **Markdown Typography (`xfAzp`):** `H2` Overpass `28px` ExtraBold, `H3` Overpass `20px` Bold, body Montserrat `17px`/`1.7`, lead paragraph styling (`19px`/`1.6`) applied **only when the first block element is `<p>`** (so `faq`, which starts directly with an `H2`, is unaffected), blockquote (`3px` `border-brand-accent`), `:::tip` callout container (`bg-brand-accent-tint`, `border-l-[3px] border-brand-accent`, `rounded-r-sm`, `px-5 py-[18px]`, `15px`/`1.55`, rendered via a lightweight remark directive/plugin or clean markdown convention), lists, links, inline code, and tables (`border-border`, `bg-surface-muted` header).
- **Navigation & Config Cutover:** Update `src/components/Navbar.astro` `Learn` link (`/rules` → `/learn`, active on `/learn` and `/learn/*`), `rbelby/site/{ru,be,en}/shell.json` (`learnLinks` and `aboutLinks`), and `rbelby/site/{ru,be,en}/flagships.json` (`secondaryHref` targets `/rules` and `/#how-it-works` → `/learn/awards`, `/learn/what-is-a-brevet`, `/learn/rules`).

## 3. Execution Tasks (The "Checklist")

- [ ] `learn` collection (`order`, `icon`, `title`, `description`) and `learn.json` site config schema in `src/content.config.ts`.
- [ ] `/learn` hub (`scNPL`) and `/learn/[slug]` detail (`GSqXy`..`Ji21u`) with sidebar `On This Page`, `More in Learn`, and `SupportCard` on `/learn/about`, across RU/BE/EN (fallback to RU).
- [ ] Migrate About, Rules, and FAQ copy into markdown and author What is a brevet and Awards & Super Randonneur.
- [ ] Markdown typography (`xfAzp`) including `:::tip` callout and conditional first-`<p>` lead styling.
- [ ] BE and EN translations for all 5 Learn pages and `rbelby/site/{ru,be,en}/learn.json`.
- [ ] Update `Navbar.astro`, `shell.json`, and `flagships.json` Learn links to `/learn` and `/learn/<slug>`.
- [ ] `npm run format`, `npm run check`, and `npm run build` pass.

## 4. Drafts & Notes (Living Document)

- Blocked by: 0019 (done).
- Note on `design/rbelby.pen`: in `rbelby.pen` (`mode: "light"`), `$bg-zinc-800` maps to `--color-surface` (`#FFFFFF`), matching `scNPL` and `GSqXy` as well as the 4 detail frames (`jG68h`, `VnS6W`, `E0o1N0`, `Ji21u`) — flag upstream if any frame intends another surface token.
