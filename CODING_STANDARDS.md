# Coding standards

Only rules a machine can't check live here. Lint, types, boundaries and the line limit run in `pnpm check`.

1. **Parse untrusted input with a schema at the edge.** Request bodies, query strings, environment variables, MusicBrainz responses and MCP tool arguments go through a Zod schema where they enter. Code past the edge trusts the parsed type and never re-checks it.
2. **Check a private list's owner in the query, not in a component.** The `lists` module filters by owner inside its SQL. A route, a page or an MCP tool never loads a list and then checks who owns it. A private list returns 404 to anyone else (S12).
3. **Label synthetic data everywhere.** Synthetic rows, the numbers measured on them and any chart or README line that shows them say "synthetic". Real catalogue numbers never mix with synthetic ones in one figure.
