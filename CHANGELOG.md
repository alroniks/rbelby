# rbelby

## 0.12.0

### Minor Changes

- fb372b7: **Move external ACP clubs and events to EmDash CMS and add Google Sheet sync** (#240)

### Patch Changes

- 94bad8e: **Update 2026 season and club statistics from official homologation records** (#241)

## 0.11.0

### Minor Changes

- 477c822: **Add Search Console redirect, status, and snippet optimizations** (#237)

### Patch Changes

- 5551916: **Bootstrap EmDash CMS foundation on Cloudflare D1, KV, and R2** (#233)
- 54fe2e9: **Show warning badge on unlinked external events and fests** (#239)

## 0.10.1

### Patch Changes

- 13efd5a: **Fix prerendered Learn pages emitting self-redirect HTML stubs** (#234)
- c2ff415: **Import full 2027 Belarusian ACP calendar and clubs into external directory** (#235)

## 0.10.0

### Minor Changes

- 5164d97: **Add scheduled site notices, live hero planned count, brand favicon set, and 2027 May workday transfer** (#231)

## 0.9.1

### Patch Changes

- dbdeb03: **Potential fix for code scanning alert no. 3: Workflow does not contain permissions** (#227)
- 1228ade: **Document EmDash CMS foundation, external directory, and Journal roadmap specs** (#228)
- 32cbc64: **Complete GitHub community standards, refresh README and contribution guides, and fix Release workflow permissions** (#229)

## 0.9.0

### Minor Changes

- 68ff4e2: **Add calendar iCal subscribe, club stats, season switchers, and filter scroll preservation** (#220)

### Patch Changes

- 69f137c: **Sync design system components, control heights, and layout rhythm** (#222)
- d9839e5: **Sync remaining desktop blocks, mobile screens, and dark mode with design** (#223)
- 95877ca: **Remove dead code, enforce clean module layering, and deduplicate UI and client helpers** (#224)
- c37d951: **Improve crawl access, canonical redirects, and initial directory HTML across the brevet directory** (#225)
- bed2bd3: **Preserve legacy brevet links and expose calendar listings in initial HTML** (#226)

## 0.8.0

### Minor Changes

- 3147590: **Implement client-side Story and PNG poster export in event ShareCard** (#214)

### Patch Changes

- dee59a7: **Rewrite public copy to sound human and drop untrue claims** (#206)
- b478624: **Align public site components and pages with updated rbel.by design** (#216)
- 2031e04: **Fix mobile view transition rejections and instrument Dataflare conversion events** (#217)
- 268cc33: **Align clubs directory with design, remove middle dots, and center badge and input text** (#218)
- bf6123e: **Ignore local working directory in Git and Prettier** (#219)

## 0.7.0

### Minor Changes

- b99fe98: **Remove legacy vault content and add Workers 301 redirects** (#201)

### Patch Changes

- 19e4183: **Align M1 specs and ticket wall with updated public site design** (#194)
- c8af234: **Switch internal events directory links to calendar** (#196)
- 811abd7: **Keep preview mode banner enabled on production until launch** (#197)
- ce63f1f: **Align calendar layout, finder filters, overview grid, and edge states with design** (#198)
- 159d3c3: **Align clubs directory layout, club card initials, and canvases with design** (#199)
- 3cb56c6: **Add localized Learn pages and switch navigation links to Learn** (#200)
- 0b11682: **Consolidate shared EventRow and FestTile components and align Event canvas** (#202)
- d0b703b: **Add ADR-0005, Spec 0032, tickets, and national directory design updates** (#203)
- ada008f: **Add Worker RPC cache, external data collections, and directory merger** (#204)
- a61bea7: **Wire merged national club and event directory across public pages** (#205)
- 1b1529e: **Align Event and Search design blocks, update Spec 0028 and 0022 tickets** (#207)
- f239ddf: **Add event rules block and share card demo grid on event pages** (#208)
- fabd4ba: **Add unified site search across events, clubs, and guides (Spec 0028)** (#209)
- f8a96a8: **Add event results, ride result, and regional rider pages** (#210)
- 0c584b4: **Add Specs 0033 and 0034 with localized OpenGraph share images** (#211)
- 9a40b34: **Add technical SEO, OpenGraph metadata, sitemaps, and structured data** (#212)
- 75b63f0: **Fix mobile responsive layout and overflow across public pages** (#213)

## 0.6.0

### Minor Changes

- 56dc8ec: **Switch rbelby to Cloudflare Workers runtime and live Brevly public API** (#192)

## 0.5.0

### Minor Changes

- 7bd7933: **Add common blocks, flat per-locale site config, and notice bars** (#183)
- 88339bb: **Add designed 404 page and close spec 0019** (#185)
- 05738ef: **Add Brevly client interface, sample fixtures, and Vitest suite** (#186)
- b7e6181: **Add clubs directory, on-demand club pages, and why-join site config** (#187)
- 20fb4a6: **Rebuild home page with per-locale story slots and live Brevly islands** (#188)
- 627af2e: **Add on-demand event detail page and close spec 0022** (#189)
- 524485a: **Add live calendar page, flagship slider, finder, and month schedule** (#190)
- 991521b: **Add Wave 2 follow-up draft review tickets for specs 0020, 0022, and 0031** (#191)

### Patch Changes

- b2090a2: **Align common blocks spec, ticket 0019-03, glossary, ADR-0004, and design** (#181)
- 36bf2de: **Apply 0019-03 session retro guardrails and checks** (#184)

## 0.4.0

### Minor Changes

- 6b310f4: **Add rbel.by brand tokens, self-hosted fonts and the new Button** (#173)
- cb50269: **Add layout shell with the new Nav and Footer and remove Preline** (#180)

### Patch Changes

- 1f6e4de: **Bump prettier-plugin-astro from 0.14.1 to 1.1.2** (#158)
- 5367414: **Bump @tailwindcss/vite from 4.3.1 to 4.3.5** (#159)
- 7bff14d: **Bump preline from 4.2.0 to 5.1.0** (#160)
- e181019: **Bump @types/node from 25.9.2 to 26.6.6** (#162)
- 90f2373: **spec/0017 tooling** (#163)
- 776e75f: **Bump @astrojs/node from 11.1.11 to 11.1.12 in the npm_and_yarn group across 1 directory** (#165)
- acc0381: **Close spec 0017 and clean up leftovers from the old plan** (#166)
- fb3a11e: **Split redesign spec into tickets** (#167)
- c8d8b16: **Bump prettier-plugin-tailwindcss from 0.8.0 to 0.8.1** (#168)
- ccd07c8: **Bump astro from 7.4.7 to 7.4.13** (#169)
- f24083a: **Bump @changesets/cli from 2.31.0 to 3.1.0** (#171)
- e2e494f: **Bump @astrojs/node from 11.1.12 to 11.1.14** (#172)
- 3c78dd4: **Bump @lucide/astro from 1.77.0 to 1.83.0** (#174)
- f2ae1da: **Bump @astrojs/markdown-remark from 7.3.6 to 7.3.10** (#175)
- d92c2f1: **Bump @types/node from 26.6.6 to 26.6.11** (#176)
- 3dc0edc: **Bump prettier from 3.8.3 to 3.10.1** (#177)
- 8798a79: **Fix Release and CI workflows after Changesets v3 and Prettier bumps** (#178)

## 0.3.2

### Patch Changes

- 08a0926: **Fix Cloudflare Pages build dependencies and deployment triggers** (#155)
- 833f0dc: **Bump the npm_and_yarn group across 1 directory with 4 updates** (#157)

## 0.3.1

### Patch Changes

- 72a4113: **Bump @astrojs/node from 10.1.4 to 11.1.11 in the npm_and_yarn group across 1 directory** (#153)

## 0.3.0

### Minor Changes

- 5a7e5b7: **A big upgrade of the UI pages and implementing the main one from the updated UI** (#143)
- 890f43e: **Add new pages for FAQ, rules, about, community, club and rider profile** (#145)

### Patch Changes

- 2d1fa45: **Fix technical debt related to the project deps usage** (#136)
- b489c63: **Bump prettier-plugin-tailwindcss from 0.7.2 to 0.8.0** (#138)
- ab71663: **Bump @types/node from 25.8.0 to 25.9.2** (#139)
- 0925928: **Bump dotenv from 17.3.1 to 17.4.2** (#140)
- 123a6d3: **Bump astro from 6.3.3 to 6.3.7** (#141)
- bb5ee8a: **Bump eslint from 10.0.3 to 10.4.1** (#142)
- 92f65dd: **Bump @tailwindcss/vite from 4.3.0 to 4.3.1** (#146)
- e37db73: **Bump eslint-plugin-astro from 1.6.0 to 1.7.0** (#147)
- 9e215a1: **Bump @tailwindcss/typography from 0.5.19 to 0.5.20** (#149)
- 93b0d9a: **Bump astro from 6.4.8 to 7.4.6** (#150)
- 2b03c17: **Fix issues with unfinished specs implementations** (#151)

## 0.2.0

### Minor Changes

- 6613030: **Finish setuping global layout, implement the proper theme switching** (#123)
- e3d5de3: **Multi-language support and routing structure** (#126)
- 3f9e979: **Implement i18n and massive design updates** (#132)
- c229fd4: **Optimize file structure for i18n support and apply updated color pallete** (#133)

### Patch Changes

- 49fda27: **Setup and configure design.md spec for the project, update logo and fonts** (#121)
- f2eeb45: **Bump prettier from 3.8.1 to 3.8.3** (#127)
- 7ea4822: **Bump preline from 4.1.2 to 4.2.0** (#128)
- 6a76198: **Bump @tailwindcss/vite from 4.2.2 to 4.3.0** (#129)
- 4ab89ee: **Bump typescript from 5.9.3 to 6.0.3** (#130)
- df713bd: **Bump @types/node from 25.5.0 to 25.8.0** (#131)
- 38bede1: **Remove from faq page a mess with dummy html**
- 78580a9: **Update auto-changeset workflow to use only PR titles** (#135)

## 0.1.0

### Minor Changes

- Implement core architecture including Astro 6, Tailwind 4, Preline, and setup Changesets for tracking semantic pull request changes.
