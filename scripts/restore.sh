#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
: "${1:?Sicherungskennung angeben}"
echo 'Änderungen seit der Sicherung gehen verloren. Zur Bestätigung JA eingeben.'
read -r answer
[ "$answer" = JA ] || exit 1
docker compose stop app
trap 'docker compose start app' EXIT
docker compose run --no-deps --rm app node scripts/storage.mjs restore "$1"
