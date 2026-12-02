# Workflow: specs → tickets → PRs

A simplified copy of Brevly's spec-driven workflow. rbel.by is a public site with no user data, so the checks stay light.

## Specs

- One feature = one file: `docs/specs/NNNN-feature-name.md` from [`_template.md`](../specs/_template.md), numbered sequentially (4 digits).
- [`docs/specs/README.md`](../specs/README.md) is the only index: milestones, readiness, dependencies, progress. There is no `ROADMAP.md` and no GitHub issue per task.
- Architecture decisions go in `docs/adr/`.
- A spec is done when every checklist item is `[x]`: `git mv` it to `docs/specs/done/NNNN-….done.md`, update the README row, run `node scripts/tickets.mjs progress --write`.

## Tickets

- A spec that takes more than one PR is split into tickets: `docs/tickets/NNNN-TT-slug.md` from [`_template.md`](../tickets/_template.md) (spec number + two-digit ticket number).
- **The wall:** a ticket file on `main` means the ticket is open. The PR implementing it **deletes its own ticket file**. Ids are never reused.
- Detail only the next tickets (`status: ready`); later ones stay `status: draft` until their blockers are merged.
- `node scripts/tickets.mjs list` shows the wall.

## GitHub

- The repo is `alroniks/rbelby` for now; it moves to `brevlylabs/rbelby` later (deferred) and joins the `brevlylabs` org Project v2 board shared with Brevly (Brevly spec 0098).
- Git stays canonical. A task may arrive as an issue on the board (cross-repo work from Brevly, a bug): if it's real work, it becomes a spec or ticket file here, with the issue number in the ticket's `gh_issue:`.
- A PR for such a ticket says `Closes #<gh_issue>` so merging closes the issue.
- No issue sync tooling here: Brevly's `sync-gh`, `state` and `guard` are not ported. Creating, labelling or closing issues needs the operator's go-ahead.

## Roles

- **Operator** approves specs and merges PRs. Nothing is committed, pushed or merged without an explicit instruction.
- **Architect agent** grills and writes specs and tickets.
- **Implementer agent** takes one ticket per session, one PR per ticket, deletes the ticket file in that PR.

## Checks

- `npm run check` — Prettier + token guard + `astro check`.
- `npm run tests` — Vitest (API client only; added in spec 0018).
- `npm run build`.
- CI runs check and build on every pull request.

## Deploy

One `wrangler.jsonc`, two Cloudflare Worker environments (spec 0031; `workers_dev: false` and `preview_urls: false`):

- **Merge to `main`** → `CLOUDFLARE_ENV=dev npm run build` + `CLOUDFLARE_ENV=dev wrangler deploy --var BREVLY_API_URL:https://dev.brevly.app/api` (`ws-rbelby-dev`) → `https://dev.rbel.by`, closed by Cloudflare Access, test data. A manual workflow run can point `dev.rbel.by` at the production API.
- **Published release** → `wrangler deploy` (`ws-rbelby`) → `https://rbel.by`, production API.

## Design

Before UI work, read the screens named in the spec in `design/rbelby.pen`, frame `rbel.by · Public Site`, with the `pencil` MCP tools. If the `pencil` MCP server is not running or unavailable, stop and warn the operator instead of reading the raw `.pen` JSON directly. Never edit the `.pen` file; flag mismatches to the operator. `design/rbelby.pen` is a copy of Brevly's `design/brevly-rbelby.pen` (2026-11-21), refreshed by the operator when the design changes there; its images are in `design/images/rbelby/`.
