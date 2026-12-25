#!/usr/bin/env bash
# Als festen SSH-Befehl außerhalb des Checkouts installieren, siehe README.
set -euo pipefail
expected=${SSH_ORIGINAL_COMMAND:-}
[[ "$expected" =~ ^[0-9a-f]{40}$ ]] || { echo 'Commit-ID fehlt oder ist ungültig.' >&2; exit 2; }
cd "$HOME/nextgiant-vps"
[[ $(git branch --show-current) == nextgiant-vps ]]
[[ $(git remote get-url origin) == https://github.com/IshakAtes/next-giant.git ]]
[[ -z $(git status --porcelain) ]] || { echo 'Lokale Änderungen auf dem VPS. Abbruch.' >&2; exit 1; }
export GIT_TERMINAL_PROMPT=0
git fetch -q --no-tags origin refs/heads/nextgiant-vps
[[ $(git rev-parse FETCH_HEAD) == "$expected" ]] || {
  echo 'Der geprüfte Commit ist nicht mehr die aktuelle Branch-Spitze. Abbruch.' >&2; exit 1
}
git merge --quiet --ff-only "$expected"
[[ $(git rev-parse HEAD) == "$expected" ]]
# Die Server- und Traefik-Ausgabe darf nicht im öffentlichen Actions-Log stehen.
if ! bash preview.sh --ci >/dev/null 2>&1; then
  echo 'Vorschau fehlgeschlagen. Docker-Protokoll des Projekts nextgiant-preview auf dem VPS prüfen.' >&2
  exit 1
fi
echo "Vorschau aktiv für $expected."
