# Penombra

A visual catalogue of synthwave and its close relatives on MusicBrainz data, with lists and an MCP server.

Read these before doing anything:

@CONTEXT.md
@GLOSSARY.md
@plan.md

More context: data limits in `data-check/README.md`, decisions in `docs/adr/`, judgement rules in `CODING_STANDARDS.md`. Which skill runs at each step (plan, build, retro), and how to fork one: `.agents/skills/README.md`. Plans: `docs/plans/`, one folder per plan, made with `/yo-create-plan`.

How a merge reaches production, where settings live and how to roll back: `docs/deploy.md`.

## Verify your work

- `pnpm install`: sets up the workspace and the git hooks. Node 26 (`.nvmrc`).
- `pnpm db:up`, `pnpm db:migrate`, `pnpm catalogue:load`: start PostgreSQL 18 in Docker, run migrations, load the catalogue that `CATALOGUE_FOLDER` names. By default that is the fixture, a cut of 20 release groups in `apps/api/fixtures/catalogue/`. Tests need `pnpm db:up` first, and load the same catalogue.
- `pnpm dev`: starts the API on port 3000 and the web app on port 5173. `pnpm build` builds the web app, which the API then serves.
- `pnpm stack:up`: builds the image and runs the production stack on http://localhost, with the fixture loaded. `pnpm test:smoke` tests it in a browser. Run `pnpm exec playwright install chromium` once first. `pnpm stack down` stops it.
- `pnpm catalogue:import <dump date>`: turns a MusicBrainz dump into catalogue files (ADR 0016). It downloads 8.6 GB, unless `DUMP_FOLDER` already holds that dump. Needs Docker, `tar` and `bzip2`. Settings: `apps/api/.env.development`.
- `pnpm catalogue:publish`: uploads the catalogue files to a public GitHub Release (ADR 0017). It writes their summary to `apps/api/catalogue-summary.json`. Only the owner runs it. `--draft` stays private and leaves the summary alone.
- `pnpm catalogue:download`: downloads the published catalogue that `apps/api/catalogue-summary.json` names into `apps/api/catalogue/` (8 MB, no token). The image build and CI run it. To load it: `CATALOGUE_FOLDER=catalogue pnpm catalogue:load`.
- `pnpm check`: format check, lint, type-check, boundaries, line limit, tests. CI runs the same command. Done means it passes.
- `pnpm format`: fixes formatting.
- `pnpm generate`: rewrites the database types, `apps/api/openapi.json` and the web app's API types. Run it after a migration or a route change. CI fails on a diff.
- The pre-commit hook runs the same checks except tests. Never skip it with `--no-verify`.

Machines check these rules: no `any`, no non-null assertion and at most 300 lines per source file. dependency-cruiser checks the 3 module boundaries (ADR 0011).

## Work rules

- Starting a ticket: only when the user runs `/yo-implement <N>`. A reply to another question is not a start.
- Branching: 1 issue, 1 branch (`gh issue develop <N>`), 1 squash-merged PR into `main`. Never commit to `main`. Why: ADR 0001.
- Worktrees: 1 issue, 1 git worktree in `.claude/worktrees/<N>`. Never switch the branch of the main checkout: other sessions share it. Steps: `.agents/skills/yo-implement/SKILL.md`.
- Commits and pull requests: `.agents/skills/yo-commit/SKILL.md` and `.agents/skills/yo-pr/SKILL.md`.
- This repo is public. Never commit email addresses or other personal details.

## Agent skills

- Issue tracker: GitHub Issues for `menor/penombra`, through `gh`. See `docs/agents/issue-tracker.md`.
- Triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.
- Domain docs: one glossary and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
