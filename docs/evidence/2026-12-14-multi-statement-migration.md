# Multi-statement migrations, the database boundary and hook time

Measured 14 December 2026 for issue #68. Versions: PostgreSQL 18 in CI, pg 8.23.1, Kysely 0.29.9.

## Does `pg` run a multi-statement file as one query?

Yes. The loader does not split files.

`0001_create_release_group.sql` holds 2 statements: `create table`, then `comment on column`. The loader passes the whole file to 1 `sql.raw(text).execute(db)` call. pg uses its simple query protocol when a query has no parameters, and that protocol accepts several statements.

Proof: [CI run 49228739163](https://github.com/menor/penombra/actions/runs/49228739163), on an empty database.

```text
Migrated: 0001_create_release_group.sql
Loaded 20 release groups
```

`kysely-codegen` then read the comment back from the database, so the second statement ran too:

```diff
+  /**
+   * Null when MusicBrainz has no release date.
+   */
   first_release_year: number | null;
```

The same run failed on that diff, because the committed types were stale. That proves the generated-file check works.

Limit: a migration file cannot use query parameters.

Not tested: a file whose second statement fails.

## Boundary 2 with `kysely` and `pg` installed

`2026-12-03-commit-brakes.md` left this half untested. A route that imports both is now rejected:

```text
error database-only-inside-modules: apps/api/src/routes/leak.ts → node_modules/.pnpm/pg@8.23.1/node_modules/pg/esm/index.mjs
error database-only-inside-modules: apps/api/src/routes/leak.ts → node_modules/.pnpm/kysely@0.29.9/node_modules/kysely/dist/index.js
error database-only-inside-modules: apps/api/src/routes/leak.ts → apps/api/src/db/client.ts
```

The app factory may import `db/client.ts` only:

```text
error app-factory-only-creates-the-database: apps/api/src/app.ts → node_modules/.pnpm/kysely@0.29.9/node_modules/kysely/dist/index.js
error app-factory-only-creates-the-database: apps/api/src/app.ts → apps/api/src/db/migrate.ts
```

## Hook time

1 of 4 measured pre-commit runs passed the 3-second budget.

| Run | Pre-commit total | API type-check |
|---|---|---|
| 1 | 2.64 s | 2.63 s |
| 2 | 2.64 s | 2.63 s |
| 3 | 2.63 s | 2.63 s |
| 4 | 3.70 s | 3.69 s |

The API type-check is the slowest check in every run. On 3 December the whole hook took 1.53 s at most. In run 4 every check was slower, and a `pnpm install` ran in the same minute.

Type-check stays in the hook for now. Issue #65 says to move it to CI if it passes the budget. Measure again on the next API ticket.
