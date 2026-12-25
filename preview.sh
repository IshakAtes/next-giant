#!/usr/bin/env bash
# Startet nur eine lokale Vorschau auf dem Linux-Server.
set -euo pipefail
cd "$(dirname "$0")"
project=nextgiant-preview
export PREVIEW_PORT="${PREVIEW_PORT:-18087}"
[[ "$PREVIEW_PORT" =~ ^[1-9][0-9]{3,4}$ ]] && ((PREVIEW_PORT >= 1024 && PREVIEW_PORT <= 65535)) || {
  echo "PREVIEW_PORT muss im Bereich 1024 bis 65535 liegen." >&2; exit 2;
}
command -v docker >/dev/null || { echo "Docker fehlt auf dem Server." >&2; exit 1; }
docker compose version
docker info >/dev/null
# Ein fremdes Projekt gleichen Namens darf nicht verändert werden.
existing=$(docker ps -aq --filter "label=com.docker.compose.project=$project")
for id in $existing; do
  owner=$(docker inspect -f '{{index .Config.Labels "de.nextgiant.preview"}}' "$id")
  [[ "$owner" == 'nextgiant-vps-v1' ]] || {
    echo "Projektname $project ist bereits belegt. Keine Änderungen durchgeführt." >&2; exit 1;
  }
done
compose=(docker compose -p "$project" -f compose.yaml -f compose.preview.yaml)
"${compose[@]}" config --quiet
"${compose[@]}" up -d --build --wait --wait-timeout 120 site
"${compose[@]}" ps site
if command -v curl >/dev/null; then
  curl -fsS --noproxy '*' --max-time 8 "http://127.0.0.1:$PREVIEW_PORT/healthz"
  echo
fi
printf 'Vorschau bereit auf 127.0.0.1:%s (VPS). Keine Änderung an DNS oder Traefik.\n' "$PREVIEW_PORT"
if [[ ${1:-} != --ci ]] && command -v python3 >/dev/null; then
  bash traefik-check.sh || echo 'Traefik konnte nicht automatisch geprüft werden.'
fi
