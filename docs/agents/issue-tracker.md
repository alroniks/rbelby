# Issue Tracker & Skill Integration

Specs and tickets live in git files (`docs/specs/` and `docs/tickets/`), not GitHub Issues. Full workflow: [`docs/agents/workflow.md`](workflow.md).

## Where work lives

- **Roadmap & progress:** `docs/specs/README.md`
- **Specs:** `docs/specs/NNNN-<slug>.md` (finished specs in `docs/specs/done/NNNN-<slug>.done.md`)
- **Open tickets (the wall):** `docs/tickets/NNNN-TT-<slug>.md` (`status: ready` or `draft`; `depends_on: [...]`; optional `gh_issue:` when linked to a GitHub issue)
- **Inspect / sync:** `node scripts/tickets.mjs list` and `node scripts/tickets.mjs progress --write`

## How skills map onto this tracker

- **`/to-spec` & `/to-tickets`:** Write `docs/specs/NNNN-<slug>.md` (from `docs/specs/_template.md`), add a row to `docs/specs/README.md`, and create `docs/tickets/NNNN-TT-<slug>.md` (from `docs/tickets/_template.md`).
- **`/implement`:**
  - Read the matching `docs/tickets/NNNN-TT-*.md` file and its parent spec.
  - Check off completed spec checklist items in `docs/specs/NNNN-*.md` and delete the ticket file `docs/tickets/NNNN-TT-*.md` as part of the ticket's changes.
  - Leave changes **uncommitted** on a feature branch per `AGENTS.md` ("No Automatic Commits") until the operator asks to commit or open a PR.
- **`/code-review`:**
  - When reviewing before an explicit commit instruction, inspect the uncommitted working tree against `main` (`git status --short`, `git diff main`, and untracked files) rather than `HEAD`.
  - Read the spec from `docs/specs/NNNN-*.md` and recover the deleted ticket text from `git show main:docs/tickets/NNNN-TT-*.md`.
