#!/bin/sh
# ROAM API — production start wrapper (Render Free tier).
#
# Render Free does NOT support preDeployCommand, so the Postgres setup
# that used to live there runs here, at container start, before the API
# starts serving traffic:
#   1. `prisma db push` — create/update tables in Neon Postgres.
#   2. `npm run seed` — idempotent seed (upserts / find-or-create only;
#      re-running it resets the demo data, it never duplicates trips/users).
#
# This runs ONLY when DATABASE_URL is a Postgres URL. With DATABASE_URL
# unset (or a file: URL) the script just starts the API on the local JSON
# store — but this script is for production only. Local dev must keep
# using `npm run dev`, never this script.
#
# Requires the Prisma client to have been generated at build time
# (render.yaml buildCommand runs `prisma generate`). If generate never
# ran, `db push` fails here and the container exits (set -e) instead of
# starting an API that would fail fast in src/db.ts anyway.
set -e

cd "$(dirname "$0")"

case "$DATABASE_URL" in
  postgres://*|postgresql://*)
    echo "[start-prod] Postgres DATABASE_URL detected — pushing schema..."
    npx prisma db push --schema prisma/schema.postgres.prisma
    echo "[start-prod] Seeding (idempotent)..."
    npm run seed
    ;;
  *)
    echo "[start-prod] No Postgres DATABASE_URL — starting API without DB setup (local-store mode)."
    ;;
esac

echo "[start-prod] Starting API..."
exec node dist/index.js
