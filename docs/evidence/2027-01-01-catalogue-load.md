# Load of the real catalogue, and the upgrade from Phase 1

Measured on 1 January 2027 for issue #151. PostgreSQL 18 in Docker, Node 26, a MacBook Pro with a 4-core Intel i5-1038NG7. 1 run each.

## The real catalogue

The files are the output of [the first full import](2027-01-01-real-import.md): 4,289 artists, 32,184 release groups and 36,250 releases. Command: `pnpm catalogue:load`, with `CATALOGUE_FOLDER` set to that output.

| Load | Time | Database size after it |
|---|---|---|
| Into empty tables | 4.1 s | 44 MB |
| Replace all rows | 7.4 s | 74 MB, with the deleted rows |
| Same catalogue again | Skipped | No change |

The second load used the same rows with another identity: a blank line at the end of `summary.json`. Every foreign key and check holds on the real data.

## The upgrade from Phase 1

`main` at `9ab9a59` prepared a database: 1 migration and 20 old fixture rows, like production. Then the new start command ran on it:

```text
Migrated: 0002_create_catalogue.sql
Loaded the catalogue in .../apps/api/fixtures/catalogue in 0.2 s
API listening on port 23151
```

`/api/release-groups/0713c531-8d14-4fd2-98ec-39da40c7190c` answered "Everyday Is Kill", 2017.

## No way back to Phase 1

The old fixture step then ran on the upgraded database, as a rollback would do. It failed:

```text
error: null value in column "artist_credit" of relation "release_group" violates not-null constraint
```

## Not measured

The load time and storage on Omegon.
