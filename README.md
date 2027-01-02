# Penombra

[![check](https://github.com/menor/penombra/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/menor/penombra/actions/workflows/check.yml?query=branch%3Amain)

A visual catalogue of synthwave and its close relatives: dark synth, retrowave and outrun. It is built on MusicBrainz data. It is in progress. Penombra is Catalan for half-light.

**Live: [penombra.menor.pro](https://penombra.menor.pro)**. No account needed.

## What works today

The live site is a walking skeleton: 1 thin path through every layer.

- The home page shows 1 release group: its title, year and MusicBrainz identifier ([page](apps/web/src/routes/release-groups.$mbid.tsx)).
- The data comes from PostgreSQL, through my own application programming interface (API) ([route](apps/api/src/routes/release-groups.ts), [query](apps/api/src/modules/catalogue/index.ts)).
- The database holds 20 real release groups, not the full catalogue ([fixture](apps/api/fixtures/catalogue/)).
- The [health endpoint](https://penombra.menor.pro/api/health) reports the database state and the running commit ([code](apps/api/src/routes/health.ts)).
- Each merge to `main` deploys. Then 4 browser tests run against the live site ([workflow](.github/workflows/check.yml), [tests](e2e/smoke.test.ts)).

## Status

**Phase 2 of 8 is starting: the data import.** Phase 1, the walking skeleton, is done ([evidence](docs/evidence/2026-12-23-phase-1-exit.md)). The phases, exit checks and success criteria are in [`plan.md`](plan.md). I update this section at the end of each phase.

Later phases will add filters by tag, year, country and label. Fans will keep public or private lists. Claude will query the catalogue and a member's lists.

## Stack

### Running today

- **Web app:** React, TanStack Router, TanStack Query, Tailwind and TypeScript ([`package.json`](apps/web/package.json), [architecture decision record (ADR) 0003](docs/adr/0003-single-page-app-with-tanstack-router.md)).
- **API:** Hono and TypeScript on Node 26 ([`app.ts`](apps/api/src/app.ts), [ADR 0009](docs/adr/0009-hono-for-the-api.md)).
- **Database:** PostgreSQL 18, with Kysely and plain migration files ([migrations](apps/api/migrations/), [diagram](docs/catalogue-tables.md), [ADR 0010](docs/adr/0010-kysely-on-pg-with-sql-migrations.md)).
- **API types:** generated from the OpenAPI document. A stale file fails the pipeline ([types](apps/web/src/api/schema.gen.ts), [ADR 0012](docs/adr/0012-api-types-generated-from-openapi.md)).
- **Module boundaries:** 3 rules, checked on each commit ([rules](.dependency-cruiser.cjs), [ADR 0011](docs/adr/0011-api-modules-by-feature-with-enforced-boundaries.md)).
- **Tests:** Vitest for the API, Playwright for the browser ([API tests](apps/api/src/app.test.ts), [browser tests](e2e/smoke.test.ts)).
- **Error tracking:** Sentry, for the API and the web app, with no personal data ([evidence](docs/evidence/2026-12-21-sentry.md)).
- **Pipeline:** GitHub Actions checks, builds and deploys ([workflow](.github/workflows/check.yml)).

### Planned, not built

- The full catalogue, imported from the MusicBrainz data dumps ([ADR 0002](docs/adr/0002-own-postgresql-from-musicbrainz-dumps.md)).
- PostgreSQL full-text and trigram search ([ADR 0005](docs/adr/0005-postgresql-search-without-search-engine.md)).
- Lists and sign-in ([ADR 0006](docs/adr/0006-server-sessions-for-guests-and-members.md)).
- A Model Context Protocol (MCP) server, so Claude can query the data ([`CONTEXT.md`](CONTEXT.md#decisions-without-an-adr)).

## How I build it

I build Penombra with AI coding agents. Their instructions live in [`.agents/skills/`](.agents/skills/). Some are adapted from other authors, and each has a credits file ([example](.agents/skills/yo-pr/CREDITS.md)).

1. I make each hard-to-reverse decision. Agents help me record it as an ADR.
2. An agent splits a spec into GitHub issues. I approve the split.
3. An agent builds each issue in its own git worktree. It reviews its work, then opens a draft pull request.
4. GitHub Actions runs 5 required checks on every pull request.
5. I read the code and the description, then merge. Sometimes I ask Claude for a tutorial on the change ([example](https://github.com/menor/penombra/pull/106#issuecomment-7801025234)).

- 1 issue, 1 branch, 1 squash-merged pull request ([ADR 0001](docs/adr/0001-github-flow-squash-merge.md)).
- Since [#58](https://github.com/menor/penombra/pull/58), each pull request lists its evidence, merge risk and omissions.
- commitlint checks Conventional Commits in a [git hook](lefthook.yml) and in [GitHub Actions](.github/workflows/commitlint.yml).

## Run it locally

You need Git, Docker, Node 26 and pnpm.

```bash
git clone https://github.com/menor/penombra.git
cd penombra
pnpm install
pnpm db:up           # start PostgreSQL in Docker
pnpm db:migrate      # create the tables
pnpm catalogue:load  # load 20 release groups
pnpm dev             # start the API and the web app
```

Open <http://localhost:5173>. The API uses port 3000 and PostgreSQL uses port 5432.

`pnpm check` runs the format, lint, type, boundary, line-limit and API tests.

## What to look at

- **The data check.** Before choosing the scope, I sampled the MusicBrainz API with 5 scripts. 26 of 26 sampled releases had a date. 1 of 26 had a producer or mixer credit. 78% of 69 artists had a Bandcamp link. The credit result made me cut a planned feature. Scripts, raw output and limits: [`data-check/`](data-check/README.md).
- **Decisions.** There are 13 ADRs so far, each with its trade-off: [`docs/adr/`](docs/adr/). The product context and the options I rejected are in [`CONTEXT.md`](CONTEXT.md).

## Hosting

Phase 1 runs on Omegon Cloud, a container host in beta ([ADR 0013](docs/adr/0013-phase-1-on-omegon-cloud.md)).

- GitHub Actions builds 1 image per commit and tests it. It then asks Omegon to run that image ([script](deploy/omegon.sh)).
- The container runs the migrations before the API starts ([`start.sh`](apps/api/start.sh)).
- The site runs 2 containers, and a deploy replaces them in turn. I measured 0 failed requests in 3 deploys on 2 January 2027 ([evidence](docs/evidence/2027-01-02-real-catalogue-on-omegon.md)).
- Rollback is a manual step.
- The full path from merge to production, with a diagram: [`docs/deploy.md`](docs/deploy.md).

The route to an OVHcloud virtual private server (VPS) is deferred. It stays as the way back, and the server is not ordered. Its [wizard](server/wizard.sh), [setup script](server/setup.sh) and [stack file](deploy/compose.yaml) stay in this repo.

## Licence

Code: [MIT](LICENSE).

The data in [`apps/api/fixtures/catalogue/`](apps/api/fixtures/catalogue/), and the published catalogue in the Docker image, come from [MusicBrainz](https://musicbrainz.org). Its tags, cover choices and first release dates are CC BY-NC-SA 3.0. The rest is CC0 (notices: [fixture](apps/api/fixtures/catalogue/LICENCE.md), [published catalogue](apps/api/import/LICENCE.md)).
