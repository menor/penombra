#!/bin/sh
# The container's start command. A host such as Omegon Cloud runs no one-off steps, so the
# container prepares its own database. The API never listens if a step fails.
set -e
node src/db/run-migrate.ts
node src/db/run-load-catalogue.ts
# `exec` makes the API process 1, so it receives the host's SIGTERM.
exec node src/index.ts
