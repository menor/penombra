---
status: accepted
date: 2026-12-28
---

# Import with SQL in a temporary database

The import loads the raw MusicBrainz tables into a temporary PostgreSQL database, and SQL picks the catalogue. A short Node script downloads the dump, checks it, loads it and writes the result to files. We chose SQL because the admission rule (ADR 0014) matches millions of rows across tables, and that is what a database does. The counting queries in [#126](https://github.com/menor/penombra/issues/126) already work this way. The cost: a run needs Docker and several GB of disk, for a catalogue of about 50 MB.

Decided in [#130](https://github.com/menor/penombra/issues/130).

## How a run works

1. **Name the dump.** The owner passes a dump date, such as `20261226-002605`. The script never picks the latest one by itself.
2. **Download and check.** It needs `mbdump`, `mbdump-derived` and `mbdump-cover-art-archive`, about 8.6 GB. Each file must match its published SHA-256. An interrupted download resumes.
3. **Load.** Only the needed tables go into a temporary PostgreSQL container, separate from the development database. They take 9.0 GB unpacked. Node loads them with `COPY`, through `pg-copy-streams`.
4. **Pick the catalogue.** SQL applies the admission rule and the exceptions, and shapes the facts of ADR 0015.
5. **Write the output.** One data file per catalogue table, with rows in a fixed order. A summary file holds the dump date, the row counts and a checksum per file.
6. **Clean up.** A successful run replaces the last good output and removes the container.

## What it promises

- **Same inputs, same files.** The same dump, exceptions and code give identical files, byte for byte. So a difference between 2 runs always comes from one of those 3.
- **A failure changes nothing.** The run stops with an error, and the last good output stays. The next run rebuilds the temporary database from zero, because a half-loaded one could give a wrong catalogue without an error.
- **The last imported dump is kept.** MusicBrainz listed only 2 full dumps on 28 December 2026, 3 days apart, so an old one can't be counted on. With the files at hand, a changed exception shows only its own effect. The folder is a setting, so it can be on an external drive.

## Where it runs

On the owner's machine first. The script needs only Node, Docker and disk space, so it can move to a hosted job.

## Tests

CI runs the real SQL on a tiny synthetic dump of about 20 artists, labelled as synthetic. Each artist covers one case, such as just above 10%, just below, a rival tag, an exception or a shared release group. The test runs twice and compares the files.

## Considered options

- **Node only, reading the files line by line.** Rejected: it needs no temporary database, but we would write by hand the matching that PostgreSQL already does.
- **SQL and a shell script.** Rejected: fewer parts, but downloads, retries and errors are harder to test than in TypeScript.
- **`psql` for the loading.** Rejected: it has to be installed, or run inside the container. `pg-copy-streams` works with any connection string, at the cost of 1 dependency.
- **A GitHub Actions job.** Deferred: it costs €0 for a public repo and doesn't need the owner's machine. But standard machines promise 14 GB of disk, and the download plus the unpacked tables take about 18 GB. It would have to load without saving the files.
- **A rented server.** Rejected: one more server to set up and patch.
- **The production database as the workspace.** Rejected: 9 GB of raw data on a host whose storage limit is unknown (ADR 0013).
- **A PostgreSQL backup file as output.** Rejected: it is harder to compare, and it carries table definitions that our migrations own.

## Consequences

- An import needs the owner's machine until it moves.
- The output is files, so every route to production stays open. [#132](https://github.com/menor/penombra/issues/132) picks one.
- The synthetic dump can't show a change in MusicBrainz's real format. The real run has to stop on one.
- Revisit if [#133](https://github.com/menor/penombra/issues/133) chooses a schedule: then test GitHub Actions first.
