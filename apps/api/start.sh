#!/bin/sh
# The container's start command. A host such as Omegon Cloud runs no one-off steps, so the
# container prepares its own database. The API never listens if a step fails, with 1 exception:
# after code 3 the catalogue failed to load, but the database still holds the old one.
set -e
node src/db/run-migrate.ts
node src/db/run-load-catalogue.ts || [ $? -eq 3 ]
# `exec` makes the API process 1, so it receives the host's SIGTERM.
exec node src/index.ts
