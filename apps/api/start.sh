#!/bin/sh
# The container's start command. A host such as Omegon Cloud runs no one-off steps, so the
# container prepares its own database. The API never listens if a step fails.
set -e
node src/db/run-migrate.ts
# Remove this step once the Phase 2 import fills the catalogue.
node src/db/run-seed.ts
# `exec` makes the API process 1, so it receives the host's SIGTERM.
exec node src/index.ts
