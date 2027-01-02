# Deploy

Every merge to `main` deploys to <https://penombra.menor.pro>, with no manual step. The one exception: a commit that is no longer the newest. The site runs on Omegon Cloud. Why: [architecture decision record (ADR) 0013](adr/0013-phase-1-on-omegon-cloud.md).

## From merge to traffic

```mermaid
flowchart TD
  merge[Merge to main] --> check & database & bundle & smoke
  check & database & bundle & smoke --> publish
  publish -->|push the tested image| registry[(GitHub Container Registry)]
  publish --> deploy
  deploy -->|commit hash| api[Omegon deploy API]
  api --> stop[1 of 2 old containers stops, the other one serves]
  registry -->|pull| start
  stop --> start[New container: migrate, load catalogue, start API]
  start --> health{After 60 s, does /api/health answer 200?}
  health -->|yes| traffic[Traffic reaches the new version, then the second container is replaced]
  health -->|no| down[The other old container should keep serving]
  traffic --> test[deploy runs the smoke test on the public site]
```

1. A merge starts 4 checks in [`check.yml`](../.github/workflows/check.yml). They run at the same time.
2. `publish` pushes the image that `smoke` tested to `ghcr.io/menor/penombra`. The tag is the commit hash.
3. `deploy` runs [`deploy/omegon.sh`](../deploy/omegon.sh), which sends that hash to Omegon's deploy API. Omegon answers 204 before the new version serves.
4. The site runs 2 containers. Omegon tells 1 old container to stop and starts a new one. The old API takes requests for 3 more seconds, then exits. Traffic waits until the new `/api/health` answers 200, which needs a working database. Then Omegon replaces the second container in the same way.
5. The script asks the public site for its commit hash, for up to 180 seconds. Then the smoke test runs against the site. It also compares the catalogue in `/api/health` with the summary in git.

`deploy` skips a commit that is no longer the newest on `main`. That newer commit gets its own deploy.

With 2 containers, a deploy should keep the site up. On 2 January 2027, 3 deploys had 0 failed requests ([measurements](evidence/2027-01-02-real-catalogue-on-omegon.md)). They changed settings, not the image. 1 of them loaded the real catalogue. With 1 container, the outage was about 32 seconds on 21 December 2026 ([measurements](https://github.com/menor/penombra/issues/73#issuecomment-7904215517)).

## What each job proves

| Job | Runs on | A pass proves |
|---|---|---|
| `check` | Pull requests and `main` | Format, lint, types, module boundaries, line limit and Vitest tests pass |
| `database` | Pull requests and `main` | Migrations and the published catalogue load into an empty database. The fixture then replaces it. The generated files are current |
| `bundle` | Pull requests and `main` | The web app builds and its route tree is current. It reports the JavaScript size, and never fails on it |
| `smoke` | Pull requests and `main` | The image builds, starts and passes the browser tests behind Caddy |
| `publish` | `main` only | The tested image is in the registry |
| `deploy` | `main` only | The public site runs this commit, holds its catalogue and passes the browser tests. If it skipped an older commit, a pass proves none of this |

A pull request can merge only when the first 4 pass, plus `commitlint`, which checks the commit messages and the title.

## Settings

The container stops at startup and names the setting when one is missing or invalid ([`config.ts`](../apps/api/src/config.ts)). Set a new one in the Omegon console before the merge that needs it. Otherwise the new containers don't start.

| Setting | Where it lives | Used by |
|---|---|---|
| `NODE_ENV`, `PORT`, `WEB_ROOT`, `CATALOGUE_FOLDER`, `RELEASE` | The image ([`Dockerfile`](../Dockerfile)). `RELEASE` is the commit hash | The API |
| `DATABASE_URL` | Omegon console | Migrations, catalogue load and API |
| `SENTRY_DSN` | Omegon console. The `penombra-api` project. GitHub holds a copy as `SENTRY_DSN_API`, which no workflow reads | The API |
| `TEST_ERROR_SECRET` | Omegon console. GitHub holds a copy, which no workflow reads | The API |
| `OMEGON_DEPLOY_KEY` | GitHub secret | `deploy` |
| `SENTRY_DSN_WEB` | GitHub secret. Built into the web app, so it is public | `smoke`, on `main` only |
| `SENTRY_ORG`, `SENTRY_AUTH_TOKEN` | GitHub secrets. They create the release, set its commits and upload the source maps. They stay out of the image | `smoke`, on `main` only |

`publish` logs in to the registry with the token that GitHub creates for each run.

If creating the release, setting its commits or uploading the source maps fails, the build fails. Nothing deploys.

These are also set in the Omegon console. Saving a setting there starts a deploy:

| Setting | Value |
|---|---|
| Image name | `ghcr.io/menor/penombra` |
| Scaling | Fixed, 2 instances |
| Healthcheck path | `/api/health` |
| Healthcheck grace period | 60 seconds. Omegon waits at least this long before it replaces the second container. A start with a load of the real catalogue took 40 s. Keep it well below the 180 s that `deploy/omegon.sh` waits |

### Links from Sentry to GitHub

Sentry links each stack frame of our code to its line on GitHub. The mapping lives in Sentry, under each project's General Settings → Connected Repositories:

| Project | Repository | Branch | Stack trace prefix | Repository prefix |
|---|---|---|---|---|
| `penombra-web` | `menor/penombra` | `main` | `../../src/` | `apps/web/src/` |
| `penombra-api` | `menor/penombra` | `main` | `/app/apps/api/` | `apps/api/` |

The web prefix comes from the source maps. The API prefix is the folder in the [`Dockerfile`](../Dockerfile). If either path changes, the links break until you update the mapping.

Checked on 23 December 2026: 1 frame in each project shows the GitHub link.

### Suspect commits

Each build on `main` creates 1 release, named by the commit hash, in `penombra-web` and `penombra-api`. The build sends Sentry the repository name and that hash ([`vite.config.ts`](../apps/web/vite.config.ts)). Sentry then reads the commits since the previous release from GitHub. It uses them to name the commit that most likely caused an issue.

- The first release with commits has no earlier one to start from. Sentry then takes up to 20 recent commits.
- The token needs a scope that can write releases, such as `org:ci` or `project:releases`. It must reach both projects.
- Sentry stores the author name and email of each commit. Both are already public on GitHub.
- The build fails if Sentry rejects the request, for example because the repository is not connected.
- Sentry reads the commits after it answers. If that step fails, the build still passes and the release lists no commits.
- The source maps go to both projects, because the plugin has 1 project setting.

Checked on 28 December 2026: the release for `427abbe` lists its commits and both projects ([evidence](evidence/2026-12-28-suspect-commits.md)).

## Migrations and the catalogue

Both run at every container start, before the API listens ([`start.sh`](../apps/api/start.sh)). CI can't reach the database. A restart runs only new migrations and changes no catalogue rows.

The image carries 2 catalogues. `CATALOGUE_FOLDER` picks the one to load:

| `CATALOGUE_FOLDER` | Catalogue | Source |
|---|---|---|
| `fixtures/catalogue`, the image's default | The fixture: 20 real release groups | [Files in git](../apps/api/fixtures/catalogue/) |
| `catalogue` | The published catalogue: 32,184 release groups | The GitHub Release that [`catalogue-summary.json`](../apps/api/catalogue-summary.json) names |

The image build downloads the published one without a token ([`download-published.ts`](../apps/api/import/download-published.ts)). A missing file or a wrong checksum fails the build. Production moves to it in [#157](https://github.com/menor/penombra/issues/157), after the trial in [#156](https://github.com/menor/penombra/issues/156).

The load step ([`load-catalogue.ts`](../apps/api/src/db/load-catalogue.ts)) does this in 1 transaction:

1. Take a database lock, so 2 containers never load at once.
2. Compare the identity of the files with the one in the database. Stop if they match. The identity is the SHA-256 of `summary.json`.
3. Check the SHA-256 and row count of each file.
4. Delete all catalogue rows and copy the new ones.
5. Compare the row counts with the summary, then record the new identity.

The tables: [`catalogue-tables.md`](catalogue-tables.md). The container logs the load time. On a laptop, the image loaded the fixture in 0.4 s and the real catalogue in 6.9 s ([measurements](evidence/2027-01-02-catalogue-in-the-image.md)). On Omegon, the real one took 15.4 s and going back to the fixture took 5.4 s ([measurements](evidence/2027-01-02-real-catalogue-on-omegon.md)).

### When a step fails

A failed migration stops the container, and the API never listens. A failed load changes no rows. What happens next depends on the database. It holds a catalogue when it has a recorded identity:

| Load result | Database holds a catalogue | New container | Alert |
|---|---|---|---|
| Success or skip | Yes | Opens | None |
| Failure | Yes, the old one | Opens with the old one | Sentry, and a red deploy |
| Failure | No | Stays down | Sentry, and a red deploy |

- **The site opens with the old catalogue.** `/api/health` answers 200 and names the old identity. The smoke test expects the new one, so `deploy` turns red.
- **The new container stays down.** With 1 container, so does the site. With 2, the other old one should keep serving. It did when an image was missing ([#122](https://github.com/menor/penombra/issues/122)). Nobody has tried a container that exits. `deploy` turns red after 180 seconds.
- **Sentry.** The load step waits up to 2 seconds for its event to leave. The event is in `penombra-api`.
- **Exit codes.** The load step exits with 3 when the old catalogue is still there. `start.sh` opens the site only after 0 or 3.
- **2 cases the table leaves out.** Both keep the new container down, even with an old catalogue:
  - The database can't be reached after the failure. Sentry still gets the event.
  - The system kills the load step, for example for lack of memory. Sentry gets no event.

Merge a fix or roll back. Tests cover each row: [`start.test.ts`](../apps/api/src/db/start.test.ts) and [`failed-load.test.ts`](../apps/api/src/db/failed-load.test.ts). Nobody has tried a failed load or migration on Omegon.

## Why the repo keeps Caddy and `compose.yaml`

Production uses neither: Omegon handles HTTPS and the domain. [`deploy/compose.yaml`](../deploy/compose.yaml) runs the image with Caddy and PostgreSQL for 3 other uses:

- `pnpm stack:up` runs the whole stack on your machine.
- The `smoke` job tests the image with the same command.
- It is the way back to a virtual private server, if Omegon stops fitting (ADR 0013).

## Prove that errors reach Sentry

Run these one at a time. `read -rs` shows no prompt, and would take the next pasted line as the secret:

```bash
read -rs TEST_ERROR_SECRET
url=https://penombra.menor.pro/api/test-error
curl -X POST -H @<(echo "X-Test-Error-Secret: $TEST_ERROR_SECRET") $url
```

"Internal Server Error" means it worked. "404 Not Found" means the secret is wrong.

"Test error, raised on purpose" then shows in `penombra-api`, with the commit hash as its release.

## Roll back

Nothing rolls back on its own. A red `deploy` job means the site may be down or broken. Step 2 was tried once, on 21 December 2026, and the site answered 200 ([result](https://github.com/menor/penombra/issues/73#issuecomment-7907511794)).

1. Pick the commit to go back to. Its `publish` job must have passed, or no image exists and the new container can't start:

   ```bash
   gh run list --workflow check --branch main --status success --json headSha,displayTitle,createdAt
   ```

2. Deploy it with the full 40-character hash. The deploy key is in the Omegon console. `read -rs` shows no prompt and keeps the key out of the shell history:

   ```bash
   read -rs OMEGON_DEPLOY_KEY && export OMEGON_DEPLOY_KEY
   bash deploy/omegon.sh <commit hash>
   ```

3. Test the site: `BASE_URL=https://penombra.menor.pro pnpm test:smoke`. Run it from a checkout of the commit you deployed. It expects that commit's catalogue.
4. Revert the bad commit through a pull request. Until then, the next merge deploys it again.

Limits:

- A rollback to a Phase 1 image is no longer supported. That means any image from before [#151](https://github.com/menor/penombra/issues/151). Its old fixture doesn't fit the new tables. The container exits.
- A rollback also brings back the catalogue of the older image.
- A rollback never undoes a migration ([ADR 0010](adr/0010-kysely-on-pg-with-sql-migrations.md)). The older image starts on the newer database, but its queries must still fit the tables.
- Images up to `b1afc1c` don't report their release. For them the script deploys, then fails after 180 seconds. Check the site by hand.

## Uptime check

A Sentry uptime monitor in `penombra-api` requests `https://penombra.menor.pro/api/health`. It lives in Sentry, not in this repo:

| Setting | Value |
|---|---|
| Method | `GET` |
| Interval | 5 minutes |
| Timeout | 10 seconds |
| Failure tolerance | 2 failures in a row |
| Recovery tolerance | 1 success |
| Allow sampling | Off |
| Alert | Email to the maintainer when the monitor opens or reopens an issue |
| Second email | The project's default alert also emails about new high-priority issues, so an outage sends 2 emails. Kept on purpose |

Tested on 23 December 2026: the monitor pointed at `/api/uptime-alert-test`, which answers 404. Both emails arrived. With the URL set back to `/api/health`, the monitor shows the site as up.

A downed site opens an issue after about 10 minutes at most. A deploy should keep the site up, so it should fail no check.

## Not verified

| Unknown | As of |
|---|---|
| A version that exits at start on Omegon, with 2 containers. With a missing image, 1 old container kept serving | 29 December 2026 |
| A migration file whose second statement fails ([evidence](evidence/2026-12-14-multi-statement-migration.md)) | 14 December 2026 |
| An older image on a database that a newer one migrated. Only a local test covers it | 21 December 2026 |
| Whether the smoke test passes after a rollback. The health endpoint answered 200 | 21 December 2026 |
| `deploy` skipping an older commit. No run on `main` since #109 needed it | 21 December 2026 |
| A failed catalogue load on Omegon, and the Sentry email for it. Local tests cover the load and the event | 1 January 2027 |
| The size of the database on Omegon. The console doesn't show it. Locally it is 47 MB with the real catalogue | 2 January 2027 |
| Omegon's storage limit and future price (ADR 0013) | 18 December 2026 |
| The idle limit of Omegon's router. We assume Envoy's default, 1 hour. The API keeps idle connections for 65 minutes ([#162](https://github.com/menor/penombra/issues/162)) | 29 December 2026 |
