#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ "$#" -ne 0 ]; then
  echo "Keine Argumente angeben. Das Passwort wird verdeckt abgefragt." >&2
  exit 1
fi
exec docker compose exec app node scripts/reset-password.mjs
