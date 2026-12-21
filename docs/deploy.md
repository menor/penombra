# Deploy

Every merge to `main` deploys. The `deploy` job in `.github/workflows/check.yml` runs `deploy/omegon.sh` with the commit hash, then the smoke test against `https://penombra.menor.pro`. It skips a commit that is no longer the newest on `main`. Why Omegon Cloud: [ADR 0013](adr/0013-phase-1-on-omegon-cloud.md).

## Settings

The API stops at startup and names the setting when one is missing or invalid. Set a new one in the Omegon console before the merge that needs it. Otherwise the site goes down.

| Setting | Where it is set |
|---|---|
| `PORT`, `WEB_ROOT`, `RELEASE` | The image |
| `DATABASE_URL` | Omegon console |
| `SENTRY_DSN` | Omegon console. The `penombra-api` project. GitHub holds the same value as `SENTRY_DSN_API` |
| `TEST_ERROR_SECRET` | Omegon console. Same value as the GitHub secret |

The web app's Sentry address is not a setting: CI builds `SENTRY_DSN_WEB` into the image on `main`. The same build uploads the source maps to `penombra-web`. A failed upload fails the build, so nothing deploys.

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

Nothing rolls back on its own. A red `deploy` job means the site may be down or broken.

1. Pick the commit to go back to. Its `publish` job must have passed, or no image exists and the site goes down:

   ```bash
   gh run list --workflow check --branch main --status success --json headSha,displayTitle,createdAt
   ```

2. Deploy it with the full 40-character hash. The deploy key is in the Omegon console. `read -rs` shows no prompt and keeps the key out of the shell history:

   ```bash
   read -rs OMEGON_DEPLOY_KEY && export OMEGON_DEPLOY_KEY
   bash deploy/omegon.sh <commit hash>
   ```

3. Test the site: `BASE_URL=https://penombra.menor.pro pnpm test:smoke`.
4. Revert the bad commit through a pull request. Until then, the next merge deploys it again.

Limits:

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

A downed site opens an issue after about 10 minutes at most. A deploy takes the site down for about 32 seconds, so it can fail 1 check but not 2.
