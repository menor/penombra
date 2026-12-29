# Commits on a Sentry release

Measured on 28 December 2026 for issue #118, with `@sentry/vite-plugin` 11.28.0. The web app was built outside Docker. A local server stood in for Sentry and logged each request.

## What the build does

| Build | Exit code | Requests |
|---|---|---|
| Token and commit hash, as on `main` | 0 | Creates the release, sets its commits, finalizes it, uploads the source maps |
| The same, but the server rejects the commits with 400 | 1 | Stops before the source map upload |
| Token, but no commit hash (the Dockerfile sets `local` instead) | 1 | 0 |
| No token, as in a pull request | 0 | 0 |

The first build sent these bodies:

```text
POST /api/0/organizations/o/releases/
{"version":"3c0be1b82ed015e42ada8fc280daefd6b5e93488","projects":["penombra-web","penombra-api"]}

PUT /api/0/organizations/o/releases/3c0be1b82ed015e42ada8fc280daefd6b5e93488/
{"refs":[{"repository":"menor/penombra","commit":"3c0be1b82ed015e42ada8fc280daefd6b5e93488"}]}
```

The build output held 0 source maps after the first build.

## Findings

- The plugin links the release to both projects. CI needs no extra command.
- With 2 projects, the plugin uploads the source maps twice, once per project.
- The request names no previous commit. Sentry's server then starts from the previous release's commit. The first release has none, so Sentry takes up to 20 recent commits ([`commits.py`](https://github.com/getsentry/sentry/blob/master/src/sentry/tasks/commits.py)).
- Setting commits needs `org:ci`, `project:releases`, `project:write`, `project:admin` or `release:write` ([`organization.py`](https://github.com/getsentry/sentry/blob/master/src/sentry/api/bases/organization.py)). Creating the release needs the same scopes, and builds on `main` already do that.

## Proved on the real Sentry

Checked on 28 December 2026, after the merge of #134. The build of `427abbe` passed, and the maintainer opened its release in Sentry.

- The release lists commits from `menor/penombra`, from `427abbe` back to at least `d055323`. The screenshot shows 8. The full count was not recorded.
- The release covers `penombra-web` and `penombra-api`, so the CI token can write to both.
- The 3 releases before it show `penombra-api` too, although their builds named only `penombra-web`. The likely cause: Sentry adds a project when it receives data for that release.

No new issue has arrived since, so no suspect commit has been seen yet.
