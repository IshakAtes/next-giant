#!/usr/bin/env bash
# Direkt aus dem lokalen Checkout starten. Git und SSH müssen installiert sein.
set -euo pipefail
cd "$(dirname "$0")"
target=${1:-}
if [[ -z "$target" ]]; then read -r -p "SSH-Ziel (Benutzer@Server oder SSH-Alias): " target; fi
if ! [[ "$target" =~ ^([a-zA-Z0-9_][a-zA-Z0-9_.-]*@)?[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]]; then
  echo "Bitte Benutzer@Server oder einen SSH-Alias angeben. Keine Optionen oder Passwörter." >&2
  exit 2
fi
git rev-parse --verify HEAD >/dev/null
if [[ -n $(git status --porcelain) ]]; then
  echo 'Zuerst lokale Änderungen prüfen und committen. Abbruch vor dem Push.' >&2; exit 1
fi
commit=$(git rev-parse HEAD)
# Ein eigenes Verzeichnis ohne fremde Dateien und ohne öffentliches Webroot.
ssh "$target" 'set -eu
command -v git >/dev/null || { echo "Git fehlt auf dem VPS." >&2; exit 1; }
command -v bash >/dev/null
docker compose version
docker info >/dev/null
umask 077
cd "$HOME"
base=nextgiant-git
if [ ! -e "$base" ]; then
  mkdir "$base"
  git init --bare -q "$base/site.git"
  git --git-dir="$base/site.git" symbolic-ref HEAD refs/heads/nextgiant-vps
  git --git-dir="$base/site.git" config receive.denyNonFastForwards true
  printf "%s\n" "nextgiant-vps-v1" > "$base/.project"
fi
test ! -L "$base" && test -f "$base/.project" && test "$(cat "$base/.project")" = nextgiant-vps-v1 && test -d "$base/site.git" || {
  echo "Fremder Pfad ~/nextgiant-git auf dem Server. Abbruch." >&2; exit 1
}'
git push "$target:nextgiant-git/site.git" HEAD:refs/heads/nextgiant-vps
ssh "$target" "bash -s -- $commit" <<'REMOTE'
set -euo pipefail
cd "$HOME/nextgiant-git"
[[ $(git --git-dir=site.git rev-parse refs/heads/nextgiant-vps) == "$1" ]] || {
  echo "Ein weiterer Push wurde erkannt. Abbruch." >&2; exit 1
}
if [[ ! -e site ]]; then
  git clone -q --no-hardlinks --branch nextgiant-vps site.git site
fi
[[ ! -L site && -d site/.git && $(git -C site remote get-url origin) == "$PWD/site.git" ]] || {
  echo "Unbekanntes Arbeitsverzeichnis. Abbruch." >&2; exit 1
}
cd site
[[ $(git branch --show-current) == nextgiant-vps && -z $(git status --porcelain) ]] || {
  echo "Der VPS enthält lokale Änderungen. Nichts überschrieben." >&2; exit 1
}
git fetch --quiet origin nextgiant-vps
git merge --ff-only "$1"
test "$(git rev-parse HEAD)" = "$1"
bash preview.sh
REMOTE
printf 'Auf dem PC für die Vorschau ausführen und geöffnet lassen:\nssh -N -L 127.0.0.1:18087:127.0.0.1:18087 %s\n' "$target"
printf 'Dann http://127.0.0.1:18087 im Browser öffnen.\n'
