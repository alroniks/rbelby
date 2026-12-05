# Design System

The rbel.by brand: colours, type, shape and interaction rules. The source is `design/rbelby.pen`, frame `rbel.by · Public Site` (read it with the `pencil` MCP tools; never edit it). The tokens live in `src/styles/global.css` `@theme`, with names that match the design variables.

**Rule:** components use the semantic tokens only (`bg-surface`, `text-text-muted`, `bg-brand-accent`, …). The raw `rb-*` palette exists so the semantic tokens have something to point at.

## Raw palette

Inspired by the Belarusian landscape.

| Token           | Value     | Meaning                                     |
| --------------- | --------- | ------------------------------------------- |
| `rb-pine`       | `#1B3F33` | Pine forest. Dark bands, footer, the brand. |
| `rb-cornflower` | `#014C9E` | Cornflower (валошка). Actions and links.    |
| `rb-lime`       | `#CEEF79` | Young sprout. Highlights and CTAs on dark.  |
| `rb-sand`       | `#F1E8D9` | Rural roads and fields. Section bands.      |
| `rb-mist`       | `#E5F0FF` | Lake mist.                                  |
| `rb-ink`        | `#071A36` | Night sky on long brevets.                  |
| `rb-ink-muted`  | `#262626` | Peat.                                       |
| `rb-paper`      | `#FFFFFF` | Paper.                                      |
| `rb-rust`       | `#B05A2E` | Rust.                                       |
| `rb-sign-green` | `#1A7A4C` | Road-sign plate. **Logo only.**             |

## Semantic tokens

Light values; dark values are in `:root.dark`.

| Group    | Tokens                                                                                                                |
| -------- | --------------------------------------------------------------------------------------------------------------------- |
| Surfaces | `surface-page` (page canvas), `surface` (cards), `surface-muted`, `surface-hover`                                     |
| Borders  | `border`, `border-strong`                                                                                             |
| Text     | `text`, `text-secondary`, `text-muted`, `text-subtle`                                                                 |
| Accent   | `brand-accent` (cornflower), `brand-accent-hover`, `brand-accent-tint`, `brand-accent-tint-border`, `brand-on-accent` |
| Ink      | `brand-ink` (pine), `brand-ink-deep` (hero shade), `brand-on-ink`, `brand-on-ink-muted`                               |
| Band     | `brand-band` (sand section band)                                                                                      |
| On dark  | `brand-highlight` (lime), `brand-on-highlight`, `brand-accent-on-dark` (+ `-hover`), `brand-on-accent-on-dark`        |

System tokens, fixed across brands:

- **Status:** `status-cancel`, `status-warn`, `status-success` (with `-bg` and `-border` on success), `status-info`, each with a `-bg`.
- **Distance:** `dist-200` (accent), `dist-300` (ink), `dist-400`, `dist-600`, `dist-1000`, plus `on-dist` (light foreground on the fixed 400+ bands). A Distance Badge picks its colour by distance band.
- **Medal tiers:** `tier-gold`, `tier-silver`, `tier-bronze`, `tier-prime` (adjusted in `:root.dark` for readable contrast on dark cards).
- **Calendar:** `cal-holiday` / `cal-holiday-bg`, `cal-cycling` / `cal-cycling-bg` / `cal-cycling-dot`, `cal-fest` / `cal-on-fest` / `cal-fest-tint`, `cal-selected-ring`, and `cal-overlap-lime`.
- **Spread bar (dark proof band):** `spread-200`, `spread-300`, `spread-400`, `spread-600`, `spread-1000`.
- **Elevation:** `shadow-popover` for calendar day and route leg popovers.

## Type

- **Headings:** Overpass 700/800/900 (`font-heading`), often uppercase. Overpass sits low in its box; headings and `.heading-nudge` shift it up by `0.035em`, while inner text inside Overpass badges and monogram circles uses `.heading-badge-text` (`0.095em`).
- **Body and UI:** Montserrat 400–800 (`font-body`; `font-sans` maps to it). Compact uppercase pill labels (`9.5px–12px`) use `.badge-text` (`0.05em`) for optical vertical centering.
- Both fonts are self-hosted through Astro's Fonts API (`fonts` in `astro.config.mjs`), with `latin` and `cyrillic` subsets in `woff2`. There is no request to Google Fonts.
- The design also uses JetBrains Mono and Inter in annotation captions only; the site doesn't load them.

| Style   | Font       | Size | Weight | Notes                   |
| ------- | ---------- | ---- | ------ | ----------------------- |
| Display | Overpass   | 56   | 900    | Uppercase, line 1.0     |
| H2      | Overpass   | 32   | 800    |                         |
| Eyebrow | Montserrat | 13   | 700    | Uppercase, tracking 1.5 |
| Body    | Montserrat | 17   | 400    | Line 1.6                |

## Shape

| Design token         | Value   | Tailwind              |
| -------------------- | ------- | --------------------- |
| `radius-s`           | 8       | `rounded-sm`          |
| `radius-m`           | 12      | `rounded-md`          |
| `radius-l`           | 20      | `rounded-lg`          |
| `radius-pill`        | 100     | `rounded-pill`        |
| `radius-button`      | 100     | `rounded-button`      |
| `radius-hero`        | 48      | `rounded-hero`        |
| `rb-radius-sm/md/lg` | 8/16/24 | `rounded-rb-sm/md/lg` |

`radius-s/m/l` use Tailwind's `sm/md/lg` keys because `rounded-s` is Tailwind's built-in start-side radius.

## Interaction states

One rule set for every block (design node `U781gt`):

- **Hover:** one step darker surface or accent (`brand-accent` → `brand-accent-hover`).
- **Focus (keyboard only):** a 3px outer ring in `brand-ink` on `:focus-visible`. Inside a dark band, put `.on-dark` on the band or the control and the ring turns `brand-highlight`.
- **Pressed:** the hover colour plus a soft inner shadow (`inset-shadow-pressed`).
- **Disabled:** 40% opacity, no hover.
- **Motion:** 150 ms ease-out (Tailwind's default `transition-*` timing), colour only, no movement. `prefers-reduced-motion` turns transitions off.

## Components

- **Control height scale (3-tier):** `36px` (`h-9`) for filter chips, tabs, navbar links, and route/external pills; `44px` (`h-11`) for toolbar inputs/selects and secondary outline buttons; `48px` (`h-12`) for primary CTAs and hero search inputs.
- **Button** (`src/components/Button.astro`): `primary`, `secondary` and `cta-on-dark`, all 48px pill buttons. It renders `<a>` with `href`, `<button>` otherwise, and takes an optional Lucide icon component.
- **Icons:** Lucide through `@lucide/astro`, as in the design. `@lucide/astro` 1.x omits brand icons (`Instagram`, …); render brand marks as inline 24×24 stroke SVGs matching Lucide's geometry.

## Dark mode

The design is light-only (Decision 12), but the site keeps its dark theme (`:root.dark`, set by the theme switch). `:root` declares `color-scheme: light` and `:root.dark` sets `color-scheme: dark` alongside explicit `select option` surface/text rules so native form popups and scrollbars match the active theme. Surfaces, `text`, `text-secondary`, `brand-ink` and `brand-on-ink` take the design's `mode: dark` values. Muted and subtle text (`#ABA39E`, `#948C86`), borders (`#2E2A26`, `#46403B`), and the other brand, tier, and distance colours (`brand-accent` `#7EB2F2` with dark text, `brand-band` `#221E1B`, `dist-400` `#8A6B10`, `dist-1000` `#0369A1`, `tier-*`) are tuned to keep WCAG AA ≥ 4.5:1 text contrast across every dark surface. Dark pine bands (`Footer`, `NoticeBar`, `CtaBand`, Rider `All-time Career` band) carry `.on-dark`, which scopes `--color-brand-ink`, `--color-brand-on-ink` and `--color-brand-on-ink-muted` back to dark pine and light foreground tokens in `:root.dark`, and pins the `brand-accent` family (plus `brand-on-accent`) to the light cornflower values so fixed brand surfaces — hero glows, cover chips and share-poster previews — render identically in both themes and match the exported poster colours. A designed dark mode is a later spec.
