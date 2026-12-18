---
status: accepted
date: 2026-12-18
---

# Phase 1 on Omegon Cloud, with the VPS as the way back

Penombra's Phase 1 runs on Omegon Cloud, a Swedish container host in an invite-only beta, instead of the OVHcloud VPS. This supersedes ADR 0008, which stays the way back. One public service runs the image that CI publishes, by its commit hash tag. The host sets up PostgreSQL in the same space, off the internet. `penombra.menor.pro` points at the service. Evidence and open questions: [#93](https://github.com/menor/penombra/issues/93).

`plan.md` sets 3 conditions for a switch. One is met: deploys from GitHub Actions, through one HTTP request. Two are not: there is no paid tier to compare with the cost cap, and PostgreSQL is set up by hand on request. We move anyway because Phase 1 holds only data we can rebuild, early access costs €0, and there is no server to build or patch before the first public URL. The cost: no uptime guarantee, no guaranteed backups, and accounts can be closed with 14 days' notice during early access. The terms also limit use to "business and professional use", and Penombra is non-commercial (ADR 0007). The host invited Penombra to early access, so we take it as fitting for now.

- **Deploy.** CI calls Omegon's deploy API with the commit hash as the image tag. The image name stays as set in the console. Tested by hand on 18 December 2026. Ticket: [#73](https://github.com/menor/penombra/issues/73).
- **Migrations and fixture.** The container runs both at start, before the API accepts requests. CI can't reach the database. If a migration fails, the container exits and the site stays down until a fix or an older image is deployed. Both steps are safe to rerun. Ticket: [#103](https://github.com/menor/penombra/issues/103).
- **Healthcheck.** `/api/health`, which answers 200 only when the database does. It keeps traffic away from a broken version. It does not keep the old version running.
- **Settings.** `DATABASE_URL` and other runtime secrets live in the Omegon console. GitHub holds the deploy key and the build's secrets.
- **Compression.** The API compresses responses, because Omegon does not ([#102](https://github.com/menor/penombra/issues/102)).
- **Stopping.** The API handles the stop signal itself, because Omegon runs it as process 1 with no init process. It stops in under 1 second ([#104](https://github.com/menor/penombra/issues/104)).
- **Data rule.** Only data we can rebuild lives on Omegon until a restore is tested: the fixture now, the catalogue import later. No real member data.

## Going back to the VPS

Either of these starts the move back. The wizard, the setup script and `deploy/compose.yaml` stay in the repo for it, and [#72](https://github.com/menor/penombra/issues/72) stays open.

- Omegon gives notice that it is closing the account or the service.
- The price gets out of hand.
- The host says a non-commercial project doesn't fit its terms.

## Considered options

- **The OVHcloud VPS now** (ADR 0008). Deferred: it meets every need at €5.34 a month including VAT, but the server has to be ordered, set up and patched first.
- **PostgreSQL as our own service on Omegon.** Rejected: `postgres:18` crash-loops there, because it may not change file ownership or permissions (tested 15 December 2026).
- **PostgreSQL at another provider.** Rejected: ADR 0008 found that the free tiers sleep, expire or hold less than the 1.5 to 3 GB estimate.
- **Migrations from CI, before the deploy.** Rejected: the database is not reachable from outside the space.

## Consequences

- Each deploy causes about 12 seconds of downtime, measured twice on 17 December 2026 with the healthcheck on. Omegon removes the old container before it creates the new one. On 18 December the new container took 6 seconds from start to listening. #73 measures it again with migrations at start.
- A version that fails to start leaves the site down, because the old one is already gone. This follows from the host's answer and the deploy log. It was not tested.
- The host plans to keep the old version serving until the new one is ready. From then on, each migration must work with the code before it.
- Going back to an older image does not undo a migration (ADR 0010).
- CI has no SSH access, so the disk check in #73 needs another way or goes away.
- The nightly backup in #75 assumes a server with a timer. The host takes no backups today and offers encrypted ones by email. Email won't fit the 1.5 to 3 GB estimate, so #75 needs a new design or waits for the VPS.
- Phase 2 needs a way to run the catalogue import from inside the space.
- Production runs no Caddy container. The local stack and the smoke test still use it.

## Settled on 17 December 2026

The first point comes from a query on the database, the rest from the host.

- PostgreSQL 18.7, with `pg_trgm` 1.6 installed. The database user may create tables and extensions.
- The database is on persistent storage, with no backups today.
- The old version does not keep serving when a new one fails.
- Running migrations at container start is fine.

## Settled on 18 December 2026

- The deploy API takes an image tag. A call answers 204 on success and 401 for a wrong or missing key.
- The old container stops in under 1 second, down from 30, after [#104](https://github.com/menor/penombra/issues/104).
- Non-commercial use fits for now: the host invited Penombra to early access.

## Unknown until Phase 2

- The storage limit and the expected price.
