---
status: accepted
date: 2026-12-28
---

# Ship the catalogue in the app's image

The app's image carries the catalogue files, and the container loads them into PostgreSQL at start. We chose this because the database can't be reached from outside its space (ADR 0013), and the migrations and the fixture already load this way. The cost: a deploy with a new catalogue keeps the site down for longer, by about 10 seconds in a local test.

Decided in [#132](https://github.com/menor/penombra/issues/132).

## From import to visitors

1. **Publish.** The owner looks at the counts of the import (ADR 0016), then runs `pnpm catalogue:publish`. It uploads the catalogue files to a GitHub Release, with a licence notice. Git holds only the summary: dump date, row counts and a checksum per file.
2. **Approve.** Each new catalogue is a pull request that changes the summary. It shows each count before and after, with the change in percent. The owner merges it.
3. **Check.** CI loads the real files into an empty database. It fails on a wrong checksum, a load error, a row that points at something missing, or counts that differ from the summary.
4. **Build.** The image build downloads the files and verifies them. The image carries the licence notice too.
5. **Load.** The container loads the catalogue after the migrations and before the API listens. The database records which catalogue it holds, so a start with the same one skips the load. A lock stops 2 containers from loading at once.

## The rules

- **A failed load keeps the old catalogue.** The load is all-or-nothing. If it fails, the site opens with the old catalogue, Sentry sends an alert and the deploy turns red. With no old catalogue, the site stays down. A failed migration still keeps the site down (ADR 0013).
- **The site shows the catalogue its image carries.** So a rollback to an older image brings back its older catalogue. If a newer migration makes those files impossible to load, the rule above applies.
- **No limit on how much a count may change.** There are no refreshes to learn from yet, so any limit would be a guess. The owner judges the change in the pull request.
- **The fixture leaves production.** Unit tests and local development keep it. `pnpm stack:up` and the smoke test use the real catalogue.

## Trial first

Omegon's load speed and storage limit are unknown. Before the first real release, we time a load there and watch the storage. By default, the host waits 30 seconds for a healthy start, and a start took 15 seconds on 21 December 2026. If the load gets close to that limit, we raise it. If we can't, the load moves behind the running API.

Result on 2 January 2027: go, after raising the 30 seconds to 60. The load took 15.4 s and the start 40 s. No request failed, because the site now runs 2 instances. The setting also makes each deploy wait that long. Storage is not measured ([evidence](../evidence/2027-01-02-real-catalogue-on-omegon.md)).

## The measurement

Local test on 28 December 2026: 245,245 **synthetic rows**, with counts close to ADR 0015 where it has them and guesses elsewhere. PostgreSQL 18 in Docker, 1 processor, 1 GB of memory, 1 run.

| Measure | Result |
|---|---|
| Files, compressed | 9.2 MB. The image was 51.5 MB |
| Size in PostgreSQL | 35 MB |
| Load into empty tables | 5 s |
| Delete all rows and load again, in 1 transaction | 10 s |

## Considered options

- **Download the files from inside the space.** Rejected for now: the image would stay smaller, but only by about 9 MB. A failed download could fail a deploy, and large downloads there are untested.
- **Upload through a protected API endpoint.** Rejected: no extra downtime, but it adds a public way to overwrite production data and a secret to guard. The host's request size and time limits are unknown.
- **Catalogue files in git.** Rejected: nothing to download, but each refresh could add about 9 MB to every clone, forever.
- **Publish as soon as the import ends.** Rejected: one step less, but nobody would see a bad import before visitors do.
- **Stay down when a load fails.** Rejected: nobody could miss it, but an older catalogue still makes a working demo.

## Consequences

- Each refresh needs a deploy.
- A rollback for a code bug can also bring back older data, and it pays the load time.
- The build depends on the GitHub Release. If someone deletes it, that catalogue can't be built again. The images already published still hold it.
- The real catalogue and the fixture must keep the same format.
- [#133](https://github.com/menor/penombra/issues/133) decides how new rows replace the old ones. It also covers list entries whose release group is gone, after a refresh or a rollback.
- Revisit when the files pass about 100 MB compressed, refreshes become daily, the site runs 2 instances ([#122](https://github.com/menor/penombra/issues/122)), or Omegon offers one-off jobs.
