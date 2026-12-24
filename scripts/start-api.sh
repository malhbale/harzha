#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -z "${DATABASE_URL:-}" ]]; then
  docker compose up -d --wait db
  # Read the actual Compose settings, including overrides in .env.
  export PGUSER="$(docker compose exec -T db printenv POSTGRES_USER)"
  export PGPASSWORD="$(docker compose exec -T db printenv POSTGRES_PASSWORD)"
  export PGDATABASE="$(docker compose exec -T db printenv POSTGRES_DB)"
  : "${PGUSER:?}" "${PGPASSWORD:?}" "${PGDATABASE:?}"
  export DATABASE_URL="host=127.0.0.1 port=5432 sslmode=disable"
fi
exec ./scripts/go-local.sh run ./cmd/server
