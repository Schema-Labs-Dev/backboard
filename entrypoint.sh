#!/bin/sh
set -e

if [ "${SEED_TRELLO}" = "true" ]; then
  echo "[entrypoint] SEED_TRELLO=true — running Trello import seed..."
  bun run db:seed:trello
  echo "[entrypoint] Trello seed complete."
fi

# Bring the database schema up to date before the server starts.
# Set RUN_MIGRATIONS=false to skip (e.g. when running several replicas).
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "[entrypoint] Running database migrations..."
  bun run db:migrate
fi

exec "$@"
