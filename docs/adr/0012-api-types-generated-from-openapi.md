---
status: accepted
date: 2026-12-02
---

# Web app types generated from the OpenAPI document

The web app gets its API types from the OpenAPI document that `@hono/zod-openapi` produces (ADR 0009). `openapi-typescript` turns the document into one type file in `apps/web`, and the file is committed. `openapi-fetch` types each call by its URL path. CI regenerates the document and the file, and fails on a diff. We chose this because the web app never imports API code, every contract change shows as a diff in a pull request, and the same document describes the API to curl and to Claude. The cost: a renamed field fails in CI, not in the editor, until the script runs.

## Considered options

- **Hono's RPC client** (`hc<AppType>`). Rejected: the web app would import the API's types, which breaks rule 1 of ADR 0011. Hono's docs warn that type checks slow down as routes grow. Only TypeScript clients benefit. Its strength: no build step, and the editor flags a rename at once.
- **A shared Zod package.** Rejected: Zod ships to the browser and counts against the S4 bundle budget. It adds a third package before a second user of it exists. Its strength: responses can be checked at runtime.
- **Types written by hand.** Rejected: two copies of the truth that drift without warning.

## Consequences

- The type generation follows the same pattern as `kysely-codegen` in ADR 0010: generate, commit, fail CI on a diff.
- A route without a Zod schema is invisible to the web app.
- Responses are not checked at runtime in the browser.
- Phase 3 picks whether to generate TanStack Query hooks as well, for example with `openapi-react-query`.
- Revisit if the generation step gets skipped often enough to slow pull requests down, or if a second TypeScript client appears that would gain from a shared package.
