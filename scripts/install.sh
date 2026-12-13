#!/usr/bin/env bash
# Auch einzeln herunterladbar. Die Anwendung selbst läuft als Benutzer node.
set -Eeuo pipefail
repo=${REPOSITORY:-Buggenbrood/EnergyInsights}
[[ $repo =~ ^[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+$ ]] || exit 2
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
if [[ ! -f $root/scripts/update.py || ! -f $root/docker-compose.yml ]]; then
  root=${INSTALL_DIR:-"$PWD/EnergyInsights"}
fi
die() { echo "$*" >&2; exit 1; }
bind_ip=""
case ${1:-} in
  --bind)
    [[ $# == 2 && -n $2 ]] || die "Bitte die lokale IPv4-Adresse des Servers angeben."
    bind_ip=$2
    ;;
  -h|--help)
    echo "Installation: bash install.sh [--bind SERVER-LAN-IP]"
    echo "Standard ohne .env: nur auf dem Server erreichbar (127.0.0.1)."
    exit 0
    ;;
  *) (( $# == 0 )) || die "Unbekannte Option. Hilfe mit --help." ;;
esac
as_root() {
  if (( EUID == 0 )); then "$@"
  elif command -v sudo >/dev/null; then sudo "$@"
  else die "Für die Paketinstallation wird sudo oder root benötigt."; fi
}
compose_ok() {
  docker compose version >/dev/null 2>&1 &&
    docker buildx version >/dev/null 2>&1 &&
    docker compose up --help | grep -- '--wait-timeout' >/dev/null
}
if ! command -v git >/dev/null || ! command -v python3 >/dev/null || ! compose_ok; then
  [[ -f /etc/os-release ]] || die "Bitte Git, Python 3 und Docker mit Compose installieren."
  . /etc/os-release
  case "$ID" in debian|ubuntu) ;; *) die "Automatische Paketinstallation nur unter Debian und Ubuntu.";; esac
  case "$(dpkg --print-architecture)" in amd64|arm64) ;; *) die "AMD64 oder ARM64 erforderlich.";; esac
  as_root apt-get update
  as_root apt-get install -y --no-remove ca-certificates curl gnupg git python3
  if ! compose_ok; then
    source_url="https://download.docker.com/linux/$ID"
    tmp=$(mktemp -d)
    trap 'rm -f "$tmp/key.asc" "$tmp/docker.list"; rmdir "$tmp"' EXIT
    curl -fsS --proto '=https' "$source_url/gpg" -o "$tmp/key.asc"
    fingerprint=$(gpg --batch --show-keys --with-colons "$tmp/key.asc" | awk -F: '$1=="pub"{n++} $1=="fpr"&&!key{key=$10} END{if(n==1) print key}')
    [[ $fingerprint == 9DC858229FC7DD38854AE2D88D81803C0EBFCD88 ]] || die "Docker-Schlüssel unbekannt."
    if ! grep -qsF "$source_url" /etc/apt/sources.list /etc/apt/sources.list.d/*; then
      as_root install -d -m 0755 /etc/apt/keyrings
      as_root install -m 0644 "$tmp/key.asc" /etc/apt/keyrings/energymonitor-docker.asc
      echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/energymonitor-docker.asc] $source_url $VERSION_CODENAME stable" > "$tmp/docker.list"
      as_root install -m 0644 "$tmp/docker.list" /etc/apt/sources.list.d/energymonitor-docker.list
      as_root apt-get update
    fi
    packages=(docker-compose-plugin docker-buildx-plugin)
    if ! command -v docker >/dev/null; then
      packages+=(docker-ce docker-ce-cli containerd.io)
    fi
    as_root apt-get install -y --no-remove "${packages[@]}"
  fi
fi
compose_ok || die "Docker Compose mit --wait-timeout wird benötigt."
if [[ ! -e $root ]]; then
  git clone -- "https://github.com/$repo.git" "$root"
fi
cd "$root"
[[ -f scripts/update.py && -f docker-compose.yml ]] || die "Ziel ist keine passende EnergyMonitor-Installation."
engine=(docker)
if ! docker info >/dev/null 2>&1; then
  if ! as_root docker info >/dev/null 2>&1; then as_root systemctl enable --now docker; fi
  engine=(as_root docker)
fi
existing=$("${engine[@]}" compose ps -aq app)
if [[ -n $existing ]]; then
  die "Installation bereits vorhanden. Für Updates ./scripts/update.sh verwenden."
fi
if [[ -n $bind_ip ]]; then
  [[ -z ${BIND+x} ]] || die "Bitte zuerst die Umgebungsvariable BIND mit unset BIND entfernen."
  python3 - "$bind_ip" <<'PYTHON'
import ipaddress
import os
import socket
import sys

try:
    ip = ipaddress.IPv4Address(sys.argv[1])
except ValueError:
    sys.exit("Ungültige IPv4-Adresse.")
if not any(ip in ipaddress.ip_network(net) for net in
           ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.1/32")):
    sys.exit("Bitte eine private LAN-Adresse oder 127.0.0.1 verwenden.")
with socket.socket() as test:
    try:
        test.bind((str(ip), 0))
    except OSError:
        sys.exit("Diese IP-Adresse ist auf dem Server nicht verfügbar.")
os.umask(0o077)
try:
    with open(".env", "x") as config:
        config.write(f"BIND={ip}\n")
except FileExistsError:
    sys.exit("Vorhandene .env bleibt unverändert. Dort BIND setzen und ohne --bind starten.")
PYTHON
fi
"${engine[@]}" compose up --build -d --wait --wait-timeout 180
version=$(python3 -c 'import json; print(json.load(open("package.json"))["version"])')
echo "EnergyMonitor $version ist bereit. Installationspfad: $PWD"
endpoint=$("${engine[@]}" compose port app 3000)
echo "Docker-Port: $endpoint"
if [[ $endpoint == 127.* ]]; then
  echo "Nur auf dem Server erreichbar. Für LAN-Zugriff BIND in $PWD/.env auf die private Server-IP setzen."
  echo "Danach im Projektverzeichnis docker compose up -d --wait ausführen."
else
  echo "Netzwerkzugriff aktiviert. Die Ersteinrichtung sofort in einem vertrauenswürdigen Netz abschließen."
fi
