# Coding standards

Only rules a machine can't check live here. Lint, types, boundaries and the line limit run in `pnpm check`.

1. **Parse untrusted input with a schema at the edge.** A Zod schema parses each input where it enters. Inputs include requests, environment variables, MusicBrainz responses and MCP tool arguments. Code past the edge trusts the parsed type.
2. **Check a private list's owner in the query, not in a component.** The `lists` module filters by owner inside its SQL. A component, route or MCP tool never loads a list and then checks its owner. A private list returns 404 to anyone else (S12).
3. **Label synthetic data everywhere.** Synthetic rows say "synthetic". So does every number, chart and README line built on them. Never mix real and synthetic numbers in one figure.
