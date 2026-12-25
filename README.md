# NextGiant AI für den Hostinger-VPS

## GitHub Actions

Der [Workflow](.github/workflows/nextgiant-vps.yml) baut ein Docker-Image, führt die Anwendungstests aus und prüft die HTTP-Antworten im laufenden Container. Bei einem Push überträgt er das getestete Image per SSH mit `docker image save` und `docker image load`. Docker Compose startet den Dienst auf dem VPS und wartet auf seinen Healthcheck.

| Auslöser | Ergebnis |
| --- | --- |
| Pull Request nach `main` oder `nextgiant-vps` | Tests beider Compose-Konfigurationen auf GitHub, kein SSH-Zugriff |
| Push auf `nextgiant-vps` | Interne Vorschau `nextgiant-preview` auf `127.0.0.1:18087` |
| Push oder Merge auf `main` | Öffentliches Projekt `nextgiant-live` hinter Traefik für `nextgiant.de` und `www.nextgiant.de` |

**Vor dem ersten Merge nach `main`** die Hinweise unter „Vor der Freigabe“ beachten. Der Workflow verwendet das externe Docker-Netz `traefik-proxy`, die EntryPoints `web` und `websecure` und den Zertifikatsresolver `letsencrypt`. Der Live-Container veröffentlicht keinen eigenen Host-Port. Der Abschlusscheck prüft HTTPS, den Inhalt der Startseite und die Weiterleitung von www. Bei einem Fehler dieses Checks bleibt der gestartete Container auf dem Server.

Der VPS braucht Docker, Docker Compose mit `--wait` und `--wait-timeout` sowie einen per SSH erreichbaren Benutzer mit Docker-Zugriff ohne sudo. DNS und E-Mail-Einträge bleiben unverändert. Ohne den optionalen SMTP-Zusatz öffnet das Kontaktformular einen E-Mail-Entwurf.

### Repository-Secrets

In [Settings → Secrets and variables → Actions](https://github.com/IshakAtes/next-giant/settings/secrets/actions) jeweils **New repository secret** wählen.

| Name | Wert |
| --- | --- |
| `VPS_HOST` | Öffentliche IP oder direkter SSH-Hostname ohne Benutzer, Protokoll und Port |
| `VPS_USER` | Linux-Benutzer mit SSH- und Docker-Zugriff |
| `VPS_SSH_KEY` | Privater OpenSSH-Schlüssel für das Deployment, vollständig mit Kopf- und Schlusszeile, ohne Passphrase |
| `VPS_HOST_KEY` | Öffentlicher Ed25519-Hostschlüssel des VPS, beginnend mit `ssh-ed25519` |
| `VPS_PORT` | Optional bei einem anderen SSH-Port als 22 |

Die bisherigen Environment-Secrets und die Variable `NEXTGIANT_DEPLOY_PREVIEW` werden nicht verwendet. Fehlen Pflichtwerte bei einem Push, schlägt das Deployment mit einem Hinweis fehl.

### Einmalige Einrichtung

Auf dem VPS in deiner vertrauten SSH-Sitzung Benutzer, Docker-Rechte und öffentlichen Server-Schlüssel prüfen.

```bash
whoami
docker info >/dev/null && docker compose version
cat /etc/ssh/ssh_host_ed25519_key.pub
```

Der letzte Befehl liefert den Wert für `VPS_HOST_KEY`. Verwende nur die Datei mit der Endung `.pub`.

Falls noch kein eigener Schlüssel für GitHub Actions existiert, auf deinem PC in Git Bash ein neues Paar erstellen. Bestehende Schlüssel nicht überschreiben. In der SSH-Zeile Benutzer, Server und bei Bedarf Port ersetzen.

```bash
mkdir -p ~/.ssh
ssh-keygen -t ed25519 -C nextgiant-actions -f ~/.ssh/nextgiant_actions -N ''
cat ~/.ssh/nextgiant_actions.pub | ssh -p 22 BENUTZER@SERVER 'umask 077; mkdir -p ~/.ssh; { printf "\nrestrict "; cat; } >> ~/.ssh/authorized_keys'
```

Unter Windows kopierst du den privaten Schlüssel in Git Bash mit `clip.exe < ~/.ssh/nextgiant_actions`. Direkt als `VPS_SSH_KEY` einfügen und die Zwischenablage anschließend leeren. Private Schlüssel gehören weder ins Projekt noch in den Chat.

Der neue Schlüssel muss SSH-Befehle wie `docker image load` ausführen dürfen. Der frühere reine Commit-Befehl über `ops/deploy-preview.sh` eignet sich dafür nicht. Verwende einen eigenen Deployment-Benutzer und einen separaten Schlüssel. Schütze den Schreibzugriff auf das Repository, weil Workflows auf Repository-Secrets zugreifen können und Docker weitreichende Rechte auf dem VPS hat.

### Start und Kontrolle

Nach dem Eintragen der Secrets pushst du auf `nextgiant-vps` oder startest den aktuellen Push-Lauf in [Actions](https://github.com/IshakAtes/next-giant/actions/workflows/nextgiant-vps.yml) mit **Re-run all jobs** neu. Prüfe, dass der Schritt zur SSH-Übertragung erfolgreich gelaufen ist.

Auf dem Server sollte der Healthcheck `{"ok": true}` melden.

```bash
docker ps --filter label=com.docker.compose.project=nextgiant-preview
curl -fsS http://127.0.0.1:18087/healthz
```

Für den Aufruf vom PC öffne einen SSH-Tunnel mit deinem normalen SSH-Zugang.

```powershell
ssh -N -L 127.0.0.1:18087:127.0.0.1:18087 BENUTZER@SERVER
```

Öffne [die Vorschau](http://127.0.0.1:18087) auf dem PC. Strg+C schließt den Tunnel.

## Manuelle Einrichtung für Traefik und den öffentlichen Start

Die folgenden Abschnitte setzen einen eigenen Projektordner auf dem VPS voraus. Bei Nutzung von GitHub Actions sind die manuellen Startbefehle nicht erforderlich. Starte keine zweite Instanz mit denselben Traefik-Routern. Für den manuellen Weg kannst du die Dateien bei Bedarf mit `git clone --branch nextgiant-vps --single-branch https://github.com/IshakAtes/next-giant.git` abrufen.

## 1. Traefik separat prüfen

Du kannst die Prüfung im Projektordner einzeln wiederholen.

```bash
bash traefik-check.sh
```

Der Check liest mit Docker und Python 3 die laufende Traefik-Konfiguration soweit erkennbar aus. Bei mehreren Instanzen gib den gewünschten Containernamen als Argument an. Der Check startet und stoppt nichts. Teile nur die kurze Zusammenfassung. Sende keine Zugangsdaten, vollständigen Inspect-Ausgaben oder Konfigurationsdateien mit Geheimnissen.

Die Angaben zu Netz, HTTP- und HTTPS-EntryPoint und Zertifikatsresolver werden später für die Datei `.env` gebraucht. Meldet der Check „unbekannt“, müssen wir die jeweilige Einstellung im bestehenden Traefik-Projekt prüfen. Bei Host-Netzwerk ist „host“ der Modus von Traefik und kein gemeinsames Docker-Bridge-Netz für diese Anwendung.

## 2. Interne Vorschau

Vorausgesetzt sind Docker Engine und Docker Compose v2 mit dem Befehl `docker compose`. Kopiere den vollständigen Projektordner inklusive der Punktdateien z. B. nach `/opt/nextgiant-vps`. Prüfe vor dem Start, dass der Compose-Projektname `nextgiant-preview` und der lokale Vorschauport 18087 frei sind. Bei einem Konflikt wähle einen anderen Projektnamen bzw. Port. Führe die folgenden Befehle im Projektordner aus.

```bash
cd /opt/nextgiant-vps
docker compose -p nextgiant-preview -f compose.yaml -f compose.preview.yaml config --quiet
docker compose -p nextgiant-preview -f compose.yaml -f compose.preview.yaml up -d --build
docker compose -p nextgiant-preview -f compose.yaml -f compose.preview.yaml ps
curl -fsS http://127.0.0.1:18087/healthz
```

Die Vorschau nutzt eine Loopback-Bindung. Das Traefik-Label ist deaktiviert. Für einen Blick vom Windows-Laptop kannst du einen SSH-Tunnel in PowerShell öffnen. Ersetze BENUTZER und SERVER durch dieselben Werte wie bei deiner üblichen SSH-Verbindung.

```powershell
ssh -N -L 127.0.0.1:18087:127.0.0.1:18087 BENUTZER@SERVER
```

Öffne im Browser http://127.0.0.1:18087 und halte das Terminal offen. Strg+C beendet den Tunnel. In diesem Modus erstellt das Formular einen Entwurf für das eigene Mailprogramm. Die Vorschau versendet selbst keine Nachrichten.

Vorschau beenden, ohne andere Compose-Projekte zu stoppen.

```bash
docker compose -p nextgiant-preview -f compose.yaml -f compose.preview.yaml down
```

## 3. Vor der Freigabe

Für das automatische Deployment genügen die bestehenden Repository-Secrets. Setze bei Hostinger den A-Eintrag für `@` auf die öffentliche IPv4-Adresse des VPS. Ein vorhandener CNAME für `www` auf `nextgiant.de` kann bestehen bleiben. Für die HTTP-Challenge muss Traefik auf Port 80 und für HTTPS auf Port 443 öffentlich erreichbar sein. Wenn die folgenden Punkte geprüft sind, löst der Merge nach `main` das Live-Deployment aus.

- Ersetze in `public/index.html` die Platzhalter für Impressum und Datenschutz durch deine geprüften Texte. Beschreibe dabei auch den tatsächlich verwendeten Mailweg, Hosting und den kurzzeitigen Missbrauchsschutz.
- Prüfe die Geschäftsangaben, das Pilotangebot, die Demos und die beiden Beispiel-PDFs.
- Prüfe die bestehenden DNS-Einträge von `nextgiant.de` und `www.nextgiant.de`. Notiere die alten Webziele für den Rückweg. Ändere beim späteren Umzug nur die Webziele. Berücksichtige vorhandene IPv6-Einträge. Lass MX, SPF, DKIM, DMARC, Verifizierungen und die übrigen Subdomains unverändert.
- Traefik muss die Docker-Labels verarbeiten und den Anwendungscontainer auf Port 8080 erreichen können. Bei einem gemeinsamen Bridge-Netz trägst du dessen exakten Namen ein. Bei Traefik im Host-Netz zuerst die Erreichbarkeit eines geeigneten Bridge-Netzes und die Docker-Provider-Konfiguration prüfen. Für einen reinen File-Provider oder eine zentrale TLS-Konfiguration ohne eigenen Resolver muss die Vorlage angepasst werden.
- Nur für den manuellen Start benötigst du die Datei `.env` anhand von `.env.example` an. Verwende die ermittelten Namen. Der Start mit dem Traefik-Zusatz schlägt bei leeren Pflichtwerten bewusst fehl. Die Vorschau bleibt davon unabhängig.
- Prüfe, ob die Domain bereits von einem anderen Router bedient wird. Die öffentlichen Ports 80 und 443 bleiben bei Traefik. Das Paket legt keine Firewall-Regeln und keine Zertifikatsspeicher an.

## 4. Direkter Mailversand

Ohne `compose.mail.yaml` bleibt der Entwurf für das Mailprogramm aktiv. Für den direkten Versand nutzt der Server Hostinger Mail über SMTP mit TLS auf Port 465. Empfänger ist ausschließlich `office@nextgiant.de`. Die Besucheradresse steht im Antwortfeld. Der Absender muss ein vorhandenes Postfach unter nextgiant.de sein. Optional ist ein separates Versandpostfach über `SMTP_LOGIN` möglich.

Speichere das Passwort ausschließlich auf deinem Server. Das folgende Beispiel setzt gewöhnliches Docker auf Linux ohne Benutzer-ID-Übersetzung voraus. Der Prozess im Container hat die UID 10001. Bei Rootless Docker oder Benutzer-ID-Übersetzung muss die Dateiberechtigung entsprechend angepasst werden.

Als Administrator in Bash im Projektordner ausführen. Die Eingabe wird nicht angezeigt und der Befehl überschreibt keine vorhandene Passwortdatei.

```bash
(
  set -e
  set -C
  umask 077
  mkdir -p secrets
  chmod 700 secrets
  read -r -s -p 'Hostinger SMTP-Passwort: ' pass
  printf '\n'
  test -n "$pass"
  printf '%s' "$pass" > secrets/smtp_password
  unset pass
  chown 10001:10001 secrets/smtp_password
  chmod 400 secrets/smtp_password
)
```

Die Passwortdatei ist vom Image-Build und von Git ausgeschlossen. Nur der Mail-Zusatz bindet sie ein. Versende weder diese Datei noch den befüllten Projektordner. Die Anwendung nimmt im Direktmodus nur Anfragen von den beiden konfigurierten HTTPS-Ursprüngen entgegen. Bei einem SMTP-Fehler bleibt der Text zum Kopieren erhalten. Die Website startet keinen automatischen zweiten Versand.

Zur Spam-Begrenzung verwendet die Anwendung ein leeres Kontrollfeld, feste Feldgrenzen, höchstens vier Anfragen je Client und 30 insgesamt in zehn Minuten je Prozess. Der Client-Schlüssel wird vorübergehend im Arbeitsspeicher gehalten. Bei IPv6 wird ein /64-Netz zusammengefasst. Beim öffentlichen Betrieb muss Traefik den Header X-Real-IP zuverlässig setzen. Halte den Container ausschließlich hinter dem vertrauenswürdigen Proxy erreichbar. Die Anwendung speichert keine Formulare in einer Datenbank. Die Verarbeitung durch das Mailpostfach und mögliche Proxy-Protokolle sind separat zu berücksichtigen.

## 5. Alternative für den manuellen Betrieb

**Erst nach Prüfung und Freigabe.** Die folgenden Befehle aktivieren das Routing für die echte Domain und den Direktversand. Verwende diese Variante nur, wenn du den Live-Dienst nicht über GitHub Actions betreibst. Die Web-DNS-Einträge müssen für die Zertifikatsausstellung zum VPS passen. Die Dateien in dieser Version enthalten noch Platzhalter.

```bash
docker compose -f compose.yaml -f compose.traefik.yaml -f compose.mail.yaml config --quiet
docker compose -f compose.yaml -f compose.traefik.yaml -f compose.mail.yaml up -d --build
docker compose -f compose.yaml -f compose.traefik.yaml -f compose.mail.yaml ps
curl -fsSI https://nextgiant.de/
curl -fsSI https://www.nextgiant.de/
curl -fsS https://nextgiant.de/api/contact
```

Prüfe das Zertifikat, die Weiterleitung von www auf die Hauptdomain, die sechs Demos, beide PDFs und eine ausdrücklich gewünschte Testanfrage bis zum Posteingang. Die Statusantwort enabled zeigt lediglich den konfigurierten Versandweg an. Der Empfang lässt sich nur an einer eingegangenen Nachricht bestätigen. Für den Betrieb ohne Direktversand lässt du den Mail-Zusatz in allen Befehlen weg.

Wenn du die Veröffentlichung zurücknehmen musst, stoppe nur diesen Dienst. Stelle bei Bedarf die zuvor notierten DNS-Webziele wieder her.

```bash
docker compose -f compose.yaml -f compose.traefik.yaml -f compose.mail.yaml stop site
```

## Lokale Tests

Die Datei `test_server.py` prüft Website, Eingabeprüfung, Mailadressierung, Fehlerfälle und Anfragelimit mit einem simulierten Mailserver. Sie versendet keine E-Mails. Ausführung in einer separaten Python-Umgebung mit installierten Abhängigkeiten aus `requirements.txt` über `python3 -B -m unittest -v test_server`.

## Technische Dokumentation

- [Hostinger Mail – Servereinstellungen](https://www.hostinger.com/support/1575756-how-to-get-email-account-configuration-details-for-hostinger-email/)
- [Traefik – Routing über Docker](https://doc.traefik.io/traefik/reference/dynamic-configuration/docker/)
- [Docker Compose – Secrets](https://docs.docker.com/compose/how-tos/use-secrets/)
