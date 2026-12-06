# Contributing to Randonneurs Belarus (rbel.by)

Thank you for helping improve **[rbel.by](https://rbel.by)**! Contributions from riders, translators, editors, and developers are all welcome.

## Ways to Help

- **Report a bug or broken link:** Let us know if something looks wrong on desktop or mobile, or if a link is out of date.
- **Improve translations & guides:** Help keep Russian (`ru`), Belarusian (`be`), and English (`en`) texts clear, natural, and accurate.
- **Update non-Brevly calendar links:** Share updated announcement or protocol links for Belarusian ACP clubs that organize rides outside Brevly.
- **Contribute code or layout fixes:** Help refine pages, accessibility, search, or performance.

## Opening Issues & Where Data Lives

Because `rbel.by` works alongside **[Brevly](https://brevly.app)**, content comes from two places:

- **Open an issue or pull request here** for website bugs, search or calendar display issues, guide and translation improvements, and updates or corrections for Belarusian ACP clubs or rides organized outside Brevly (editors manage `external_clubs` and `external_events` directly in EmDash).
- **Managed live on [Brevly](https://brevly.app):** Clubs that organize their rides on Brevly maintain their own dates, routes, registration windows, and official results there, and `rbel.by` shows them automatically. If you have a question about event registration or a specific ride protocol, contact the organizing club (or email [info@rbel.by](mailto:info@rbel.by) if you are unsure who to reach).

## Translations & Editorial Content (`RU` / `BE` / `EN`)

For small wording fixes or translation improvements, you do not need to install anything locally—you can edit files directly in GitHub's web editor and open a pull request:

- **Interface strings:** `src/i18n/locales/ru.json` (default), `src/i18n/locales/be.json`, and `src/i18n/locales/en.json` — keep keys aligned across all three files.
- **Learn guides:** `rbelby/learn/*.md` (Russian source), `rbelby/learn/be/*.md` (Belarusian), and `rbelby/learn/en/*.md` (English).
- **Regional copy & links:** `rbelby/site/{ru,be,en}/*.json` and `rbelby/site/links.json`.
- **Domain terms:** Follow [`GLOSSARY.md`](GLOSSARY.md) so cycling terms (_brevet_, _Flèche_, _fest_, _OTL_, _DNF_) stay consistent (for example, never calling a brevet a "race").

## Running the Site Locally (for Code & Layout Changes)

1. Ensure **Node.js 22** (`.node-version`) is installed.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the local dev server:
   ```bash
   npm run dev
   ```
   The site runs at `http://localhost:4321` using built-in offline sample data, so no external accounts or API credentials are needed.

Before opening a pull request with code or configuration changes, verify everything locally:

```bash
npm run format
npm run check
npm run tests
npm run build
```

Please write commits, pull request titles, and documentation in plain **English** without conventional-commit prefixes (such as `feat:`, `fix:`, or `chore:`).

## Architecture & Deeper Reference

- [`docs/CONSTITUTION.md`](docs/CONSTITUTION.md) — core architectural principles (`.astro` components, Tailwind CSS 4, vanilla JS)
- [`DESIGN.md`](DESIGN.md) — semantic design tokens and visual rules
- [`docs/specs/README.md`](docs/specs/README.md) — milestones and feature specs
- [`docs/agents/workflow.md`](docs/agents/workflow.md) — specs, tickets, and release workflow
- [`AGENTS.md`](AGENTS.md) — guidelines for AI coding assistants
- [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) — community participation standards
