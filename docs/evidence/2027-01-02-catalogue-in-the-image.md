# The real catalogue in the image

Measured on 2 January 2027 for issue #155. Docker on a MacBook Pro with a 4-core Intel i5-1038NG7, PostgreSQL 18 in a container. 1 run each.

The image carries the GitHub Release `catalogue-20261226-002605-13ff19ab930c`: 4,289 artists, 32,184 release groups and 36,250 releases. Its files add 8 MB.

## Starting the image with each catalogue

The same image started 5 times with `docker run`. Runs 2 to 5 share 1 database and follow the steps of the trial (#156). "Healthy" counts from `docker run` to the first 200 from `/api/health`.

| Start | `CATALOGUE_FOLDER` | Load | Healthy after | Database size |
|---|---|---|---|---|
| 1. Empty database | `catalogue` | 6.9 s | 11.9 s | 44 MB |
| 2. Empty database | Not set: the fixture | 0.4 s | 6.4 s | 8.6 MB |
| 3. Real replaces fixture | `catalogue` | 6.9 s | 11.4 s | 47 MB |
| 4. Same again | `catalogue` | Skipped | 5.9 s | 47 MB |
| 5. Fixture replaces real | Not set | 5.9 s | 10.3 s | 47 MB |

- After starts 1, 3 and 4, `/api/health` named `13ff19ab930c...`, the SHA-256 of `apps/api/catalogue-summary.json`.
- After starts 2 and 5, it named `dc00ceef216b...`, the fixture.
- After start 3, `/api/release-groups/05f453cf-b4ac-4849-8194-60758ed64fa4` answered "No Message", 1985. The fixture lacks it. After start 5 it answered 404.
- Going back deletes the rows, but the database kept its size.

## A damaged file

1 value in `tag.tsv.gz` changed. The file was still valid gzip, with the same row count.

| Step | How | Result |
|---|---|---|
| Image build | A copy of the repo, with the GitHub Release address pointed at a local server | Exit code 1: `tag.tsv.gz does not match its SHA-256 in summary.json` |
| CI load | `pnpm catalogue:load` on a migrated, empty database | Exit code 1, same message. The database holds no catalogue |

`failed-load.test.ts` covers a wrong count and a missing reference in the same loader.

## Not measured

Load time, outage and storage on Omegon: #156.
