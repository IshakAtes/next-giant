#!/usr/bin/env bash
# Nur lesend. Aufruf: bash traefik-check.sh [Containername]
set -eu
if (( $# > 1 )); then echo 'Aufruf: bash traefik-check.sh [Containername]'; exit 2; fi
command -v python3 >/dev/null || { echo 'Python 3 fehlt.'; exit 1; }
command -v docker >/dev/null || { echo 'Docker CLI fehlt.'; exit 1; }
exec python3 -I - "$@" <<'PY'
import json, re, subprocess, sys

def docker(*args):
    try:
        return subprocess.check_output(['docker', *args], stderr=subprocess.DEVNULL,
                                       timeout=20).decode('utf-8', 'replace').strip()
    except (OSError, subprocess.SubprocessError):
        return None

def inspect(cid, *fields):
    fmt = '[' + ','.join('{{json .' + f + '}}' for f in fields) + ']'
    try:
        return json.loads(docker('inspect', '--type', 'container', '--format', fmt, cid) or '')
    except ValueError:
        return None

# Nur kurze, einfache Bezeichner aus den vorgesehenen Feldern anzeigen.
def name(s):
    if (re.fullmatch(r'[A-Za-z][A-Za-z0-9_-]{0,47}', s)
            and not re.search(r'(?i)^(?:gh[pousr]_|github_pat_|sk-|eyJ|AKIA|glpat-|xox.-)|[A-Za-z0-9]{28}', s)):
        return s
    return '[ausgeblendet]'

def listing(items):
    return ', '.join(sorted(set(items))) or 'unbekannt'

print('NextGiant – Traefik-Check (nur lesend)')
version = re.fullmatch(r'v?(\d+\.\d+(?:\.\d+)?)(?:[-+].*)?', docker('compose','version','--short') or '')
print('Docker Compose:', version[1] if version else 'unbekannt')
rows = docker('ps', '--format', '{{.ID}}\t{{.Image}}\t{{.Names}}')
if rows is None:
    sys.exit('Docker nicht erreichbar oder Zugriff fehlt.')
ids, hits = [], []
for row in rows.splitlines():
    parts = row.split('\t')
    if len(parts) != 3: continue
    cid, image, container = parts
    ids.append(cid)
    base = image.rsplit('/',1)[-1].split('@')[0].split(':')[0]
    if (container == sys.argv[1] if len(sys.argv) > 1 else base == 'traefik'):
        hits.append(cid)
if len(hits) != 1:
    sys.exit('Kein eindeutiger laufender Traefik. Bitte mit bash traefik-check.sh CONTAINERNAME aufrufen.')
data = inspect(hits[0], 'HostConfig.NetworkMode','NetworkSettings.Networks','NetworkSettings.Ports','Args')
if data is None:
    sys.exit('Traefik konnte nicht geprüft werden.')
mode, networks, ports, args = data
print('Netzmodus:', name(mode) if mode else 'unbekannt')
print('Netzwerke:', listing(name(n) for n in networks or {}))
provider, ep, tls, webports = set(), {}, set(), {80,443}
for arg in args or []:
    key, eq, value = arg.partition('=')
    raw, key = key, key.lower()
    if key == '--providers.docker':
        if not eq or value.lower() == 'true': provider.add('aktiviert')
        elif value.lower() == 'false': provider.add('deaktiviert')
    if key in ('--providers.docker.exposedbydefault','--providers.docker.endpoint',
               '--providers.docker.network','--providers.docker.watch'):
        provider.add('konfiguriert')
    match = re.fullmatch(r'(?i)--entrypoints\.([\w-]+)\.(address|http\.tls\.certresolver)',raw)
    if match:
        label = name(match[1])
        ep.setdefault(label, label)
        port = re.fullmatch(r'.*:(\d{1,5})(?:/(?:tcp|udp))?',value.lower())
        if match[2].lower() == 'address' and port and 0 < int(port[1]) <= 65535:
            ep[label] = label + ' (Port ' + port[1] + ')'
            if int(port[1]) in (80,443) or match[1].lower() in ('web','websecure','http','https'):
                webports.add(int(port[1]))
        if match[2].lower() == 'http.tls.certresolver' and value:
            tls.add(name(value))
    match = re.fullmatch(r'(?i)--certificatesresolvers\.([\w-]+)\.acme\.(?:email|storage|caserver|tlschallenge|httpchallenge(?:\.entrypoint)?|dnschallenge(?:\.provider)?)',raw)
    if match: tls.add(name(match[1]))
bound = set()
for dest, bindings in (ports or {}).items():
    port, _, proto = dest.partition('/')
    if not re.fullmatch(r'[0-9]{1,5}',port) or proto not in ('tcp','udp'): continue
    for binding in bindings or []:
        src = binding.get('HostPort','')
        if re.fullmatch(r'[0-9]{1,5}',src) and (int(src) in (80,443) or int(port) in webports):
            bound.add(src + ' → ' + dest)
print('Webports (Host → Container):', 'bei Host-Netz nicht über Docker prüfbar' if mode == 'host' else listing(bound))
print('Docker-Provider (CLI):', listing(provider - {'konfiguriert'} if len(provider)>1 else provider))
print('EntryPoints (CLI):', listing(ep.values()))
print('Zertifikatsresolver (CLI):', listing(tls))

refs, certs = set(), set()
incomplete = False
for cid in ids:
    labels = inspect(cid, 'Config.Labels')
    if labels is None:
        incomplete = True
        continue
    for key, value in (labels[0] or {}).items():
        m = re.fullmatch(r'traefik\.(?:http|tcp|udp)\.routers\.[^.]+\.(entrypoints|tls\.certresolver)',key.lower())
        if not m or not value: continue
        if m[1] == 'entrypoints':
            refs.update(name(s.strip()) for s in value.split(',') if s.strip())
        else:
            certs.add(name(value.strip()))
print('EntryPoints (Router-Labels):', listing(refs))
print('Zertifikatsresolver (Router-Labels):', listing(certs))
if incomplete: print('Einzelne Container waren nicht auslesbar.')
print('Labels zeigen nur Verweise. Konfigurationsdateien und Umgebungsvariablen wurden nicht gelesen.')
PY
