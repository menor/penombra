---
status: proposed
date: 2026-12-17
---

# Phase 1 on Omegon Cloud, with the VPS as the way back

Penombra's Phase 1 runs on Omegon Cloud, a Swedish container host in an invite-only beta, instead of the OVHcloud VPS. Once accepted, this supersedes ADR 0008. One public service runs the image that CI publishes, by its commit hash tag. The host sets up PostgreSQL in the same space, off the internet. `penombra.menor.pro` points at the service. Evidence and open questions: [#93](https://github.com/menor/penombra/issues/93).

`plan.md` sets 3 conditions for a switch. One is met: deploys from GitHub Actions, through one HTTP request. Two are not: there is no paid tier to compare with the €10 cap, and PostgreSQL is set up by hand on request. We move anyway because Phase 1 holds only data we can rebuild, early access costs €0, and there is no server to build or patch before the first public URL. The cost: no uptime guarantee, no guaranteed backups, and accounts can be closed with 14 days' notice during early access.

- **Migrations and fixture.** The container runs both at start, before the API accepts requests. CI can't reach the database. If a migration fails, the container exits and the site stays down until a fix or an older image is deployed. Both steps are safe to rerun. Ticket: [#103](https://github.com/menor/penombra/issues/103).
- **Healthcheck.** `/api/health`, which answers 200 only when the database does. It keeps traffic away from a broken version. It does not keep the old version running.
- **Settings.** `DATABASE_URL` and other runtime secrets live in the Omegon console. GitHub holds the deploy key and the build's secrets.
- **Compression.** The API compresses responses, because Omegon does not ([#102](https://github.com/menor/penombra/issues/102)).
- **Data rule.** Only data we can rebuild lives on Omegon until a restore is tested: the fixture now, the catalogue import later. No real member data.

## Going back to the VPS

Any one of these starts the move back. The wizard, the setup script and `deploy/compose.yaml` stay in the repo for it, and [#72](https://github.com/menor/penombra/issues/72) stays open.

- Omegon gives notice that it is closing the account or the service.
- The price for Penombra passes €10 a month including VAT.
- Phase 4 is about to store real member lists, and no restore has been tested.

## Considered options

- **The OVHcloud VPS now** (ADR 0008). Deferred: it meets every need at €5.34 a month including VAT, but the server has to be ordered, set up and patched first.
- **PostgreSQL as our own service on Omegon.** Rejected: `postgres:18` crash-loops there, because it may not change file ownership or permissions (tested 15 December 2026).
- **PostgreSQL at another provider.** Rejected: ADR 0008 found that the free tiers sleep, expire or hold less than the 1.5 to 3 GB estimate.
- **Migrations from CI, before the deploy.** Rejected: the database is not reachable from outside the space.

## Consequences

- Each deploy causes about 12 seconds of downtime, measured twice on 17 December 2026 with the healthcheck on. Omegon removes the old container before it creates the new one. #73 measures it again with migrations at start.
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

## Open until the host answers

Accept this ADR only when these are settled. A "no" to the last one reopens the decision.

- The storage limit and the expected price.
- Whether a non-commercial project fits the "business and professional use" term. ADR 0007 relies on Penombra staying non-commercial.
