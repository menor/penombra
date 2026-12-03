# Commit brakes: hook time and rejected commits

Measured 3 December 2026 for issue #66. Machine: macOS laptop, x86_64, 8 cores. Node 26.11.1, pnpm 11.24.0, lefthook 2.2.4.

The repo held 2 placeholder source files. Times will grow with the code. Measure again when the hook feels slow.

## Hook time

The pre-commit hook runs 5 checks in parallel. Its time is the slowest check: type-check.

| Run | Pre-commit total | Type-check | Boundaries | Lint | Format | Line limit |
|---|---|---|---|---|---|---|
| First real commit | 2.09 s | 2.08 s | 0.79 s | 0.24 s | 0.17 s | 0.11 s |
| 11 deliberate commits | 1.76 to 2.10 s | 1.75 to 2.09 s | 0.61 to 0.71 s | 0.12 to 0.14 s | 0.12 to 0.15 s | 0.07 to 0.10 s |

Result: 2.10 s at most, under the 3-second budget. Type-check stays in the hook.

The `commit-msg` hook runs commitlint after it, in 1.02 to 1.17 s. That hook predates this budget.

TypeScript is 6.0.3, not 7.0. dependency-cruiser cannot read TypeScript 7.0, and then reports 0 modules with exit code 0. It supports 7.1 and later. TypeScript 7 type-checks faster, so upgrading should cut the hook time.

## Rejected commits

One commit attempt per brake, each with one violation. Output trimmed to the failing lines.

**Lint: `any`**

```text
apps/api/src/any.ts:1:22: error typescript(no-explicit-any): Unexpected `any`. Specify a different type.
🥊 lint (0.14 seconds)
```

**Lint: non-null assertion**

```text
apps/api/src/nonnull.ts:1:34: error typescript(no-non-null-assertion): Forbidden non-null assertion.
🥊 lint (0.12 seconds)
```

**Type-check**

```text
apps/api typecheck: src/types.ts(1,14): error TS2322: Type 'string' is not assignable to type 'number'.
🥊 typecheck (1.90 seconds)
```

**Boundary 1: the web app imports the API**

```text
error web-never-imports-api: apps/web/src/leak.ts → apps/api/src/index.ts
🥊 boundaries (0.71 seconds)
```

**Boundary 2: a route imports the database**

```text
error routes-never-import-database: apps/api/src/routes/r.ts → apps/api/src/db/client.ts
🥊 boundaries (0.70 seconds)
```

**Boundary 3: a module imports another module's internals**

```text
error modules-import-only-interfaces: apps/api/src/modules/lists/index.ts → apps/api/src/modules/catalogue/queries.ts
🥊 boundaries (0.62 seconds)
```

**Line limit: 301 lines**

```text
apps/api/src/long.ts: 301 lines. The limit is 300. Split the file.
🥊 lines (0.10 seconds)
```

**Format: fixed, not rejected**

The hook formats staged files and stages the result, so formatting never reaches review. A badly formatted file went in as `export const   f=( )=>{return "x"}` and was committed as:

```ts
export const f = () => {
  return 'x';
};
```

`pnpm check` runs `oxfmt --check`, so CI rejects formatting that skips the hook.

## Not yet verified

- Boundary 2 also forbids `kysely` and `pg` in routes. Neither package is installed yet, so that half is untested. Test it once the API ticket installs them.
