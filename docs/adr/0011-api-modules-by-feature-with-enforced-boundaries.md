---
status: accepted
date: 2026-12-02
---

# API modules by feature, with enforced boundaries

The API is split by feature module: `catalogue` first, then `lists` and `accounts`. Each module exposes one small interface. Kysely is imported only inside modules and `src/db/`, which holds the connection, migrations and seed. dependency-cruiser enforces 3 rules in the pre-commit hook and in CI:

1. `apps/web` never imports `apps/api`.
2. Routes never import the database.
3. A module never imports another module's internals, only its interface.

We chose this because one feature lives in one folder, and a rule that a machine checks cannot be skipped by a person or an agent. The cost: a module interface to design before each feature, and a check to keep fast.

## Considered options

- **Layers by type** (`routes/`, `services/`, `repositories/`). Rejected: one feature spreads across 3 folders. Nothing stops a route from querying a private list without the owner check that S12 needs.
- **Boundaries as a written convention only.** Rejected: conventions drift, and agents write much of this code.

## Consequences

- The app factory creates the database connection and passes it to each module. It may import `db/client.ts` and nothing else from the database.
- Phase 1 builds only `catalogue`, with one function: get one release group.
- The private-list owner check (S12) lives inside the `lists` module's queries. Routes cannot bypass it.
- The catalogue import (`apps/api/import/`, ADR 0016) is the 1 exception to rule 2. It may use the PostgreSQL driver for its own temporary database, but not Kysely or `src/db/`. It stays out of the image.
- Rule 1 rules out Hono's RPC client, which imports the API's types into the web app. See ADR 0012.
- Revisit if a module interface needs more than about 10 functions, or if two modules keep calling each other. Either one means a boundary is in the wrong place.
