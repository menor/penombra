# Multi-statement migrations and the database boundary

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

The pre-commit hook took 2.63 to 2.64 s over 3 commits, up from 1.53 s at most. The API type-check is the slowest check, at 2.63 s. The budget is 3 s.

A fourth run took 3.70 s.
