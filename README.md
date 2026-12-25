# NextGiant AI für den Hostinger-VPS

Dieses Paket enthält die Website mit sechs Demos, zwei Muster-PDFs und dem Kontaktformular. Ein einzelner Python-Container liefert die Seite aus und bearbeitet Anfragen. Dein vorhandener Traefik übernimmt später die Weiterleitung und HTTPS. Das Paket installiert keinen zweiten Proxy. Es enthält keine Passwörter und ändert weder DNS noch dein Postfach.

## Erststart auf dem VPS

Im Terminal des vorgesehenen Linux-Benutzers mit Docker-Rechten die Befehle nacheinander ausführen. Git, Bash und Docker Compose mit `--wait` müssen vorhanden sein. Das Skript nutzt Port 18087 auf der Loopback-Adresse und zeigt zum Schluss bei installiertem Python 3 die erkannten Traefik-Einstellungen.

```bash
git --version
docker compose version
docker ps --format 'table {{.Names}}\t{{.Status}}'
cd "$HOME"
git clone --branch nextgiant-vps --single-branch https://github.com/IshakAtes/next-giant.git nextgiant-vps
cd "$HOME/nextgiant-vps"
bash preview.sh
docker network ls --filter driver=bridge --format '{{.Name}}'
```

Bei Fehlern anhalten. Falls der Ordner schon existiert, den vorhandenen Checkout prüfen und keinen Ordner löschen. Für die Vorschau auf dem eigenen PC in einem zweiten Terminal den SSH-Tunnel öffnen. Ersetze `BENUTZER@SERVER` durch dein übliches SSH-Ziel.

```powershell
ssh -N -L 127.0.0.1:18087:127.0.0.1:18087 BENUTZER@SERVER
```

Öffne [die Vorschau](http://127.0.0.1:18087) auf dem PC. Strg+C schließt den Tunnel. Um den Vorschaudienst zu stoppen, führe im Projektordner auf dem VPS `docker compose -p nextgiant-preview -f compose.yaml -f compose.preview.yaml down` aus.

## GitHub Actions

[NextGiant VPS](.github/workflows/nextgiant-vps.yml) läuft bei Pushes auf `nextgiant-vps` und Pull Requests mit diesem Ziel. Die Prüfung umfasst JavaScript, Bash, Compose, den Image-Build, sechs Tests mit simuliertem Mailversand und einen HTTP-Test aller ausgelieferten Dateien. Die Prüfung braucht keine Secrets. Die Live-Domain und das Mailpostfach bleiben unverändert.

### Optionale automatische Vorschau

Für den manuellen Erststart ist dieser Abschnitt nicht nötig. Für automatische Updates muss der oben angelegte Checkout unter `~/nextgiant-vps` liegen. Das Deployment ist nur bei einem Push nach erfolgreichen Tests aktiv, wenn du es unten ausdrücklich einschaltest. Pull Requests erhalten keinen Deployment-Zugang.

1. Verwende einen eigenen SSH-Schlüssel für die Vorschau. Behalte deinen normalen Login getrennt. Der Benutzer auf dem VPS braucht Docker-Rechte. Beschränke Schreibrechte auf dem GitHub-Branch auf vertrauenswürdige Personen, da der Branch Code auf dem VPS ausführen kann.
2. Installiere auf dem VPS für diesen Benutzer den festen SSH-Befehl. Führe die folgenden Befehle im Checkout aus.

```bash
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
install -m 700 ops/deploy-preview.sh "$HOME/.ssh/nextgiant-preview"
printf 'restrict,command="%s/.ssh/nextgiant-preview" ' "$HOME"
cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub
```

Die letzte Zeile ist der **öffentliche Server-Schlüssel** für `VPS_HOST_KEY`. Für die Anmeldung braucht es ein separates Schlüsselpaar. Trage in `~/.ssh/authorized_keys` für den Deployment-Benutzer eine **zusätzliche Zeile** mit dem eben ausgegebenen Präfix bis einschließlich des Leerzeichens und dem **öffentlichen Deployment-Schlüssel** ein. Bestehende Schlüssel behalten. Das folgende Beispiel zeigt die Form.

```text
restrict,command="/home/deploy/.ssh/nextgiant-preview" ssh-ed25519 DEIN_OEFFENTLICHER_DEPLOYMENT_SCHLUESSEL
```

3. Richte auf GitHub unter **Settings → Environments** die Umgebung `nextgiant-preview` ein. Beschränke die Deployment-Branches auf `nextgiant-vps`. Lege dort diese vier Environment Secrets an.

| Name | Wert |
| --- | --- |
| `VPS_HOST` | Server-IP oder SSH-Hostname ohne Benutzer und Port |
| `VPS_USER` | Linux-Benutzer des Checkouts |
| `VPS_SSH_KEY` | Vollständiger privater Schlüssel des separaten Deployment-Schlüsselpaares im OpenSSH-Format ohne Passphrase |
| `VPS_HOST_KEY` | Geprüfter öffentlicher Server-Schlüssel einschließlich `ssh-ed25519`, ohne Kommentar oder Hostnamen |

4. Setze unter **Settings → Secrets and variables → Actions → Variables** die Repository-Variable `NEXTGIANT_DEPLOY_PREVIEW` auf `true`. Bei einem anderen SSH-Port setze dort zusätzlich `VPS_PORT`. Standard ist 22.
5. Beim nächsten Push fordert der Workflow nur den geprüften Commit an. Das Server-Skript prüft die Branch-Spitze, verweigert lokale Änderungen und aktualisiert den Checkout ausschließlich per Fast-Forward. Ein veralteter Lauf kann die Vorschau nicht zurücksetzen. Zum Deaktivieren die Variable wieder entfernen. Die separate Live-Konfiguration folgt weiter unten.

Private Schlüssel bleiben außerhalb des Projekts. Der automatische Ablauf verwendet den eingeschränkten SSH-Befehl und prüft den hinterlegten öffentlichen Server-Schlüssel. Wenn du das Skript für den SSH-Befehl änderst, prüfe die Änderungen und installiere die Datei erneut.

## Alternative ohne GitHub

**Du hast den Git-Checkout auf deinem PC.** Öffne Git Bash im Projektordner und starte `bash push-vps.sh`. Gib dein übliches SSH-Ziel ein, etwa `benutzer@server`. Bei einem anderen Port oder eigenem Schlüssel kannst du einen SSH-Alias nutzen. Prüfe bei der ersten Verbindung den Host-Schlüsselfingerabdruck. SSH kann mehrmals nach der Anmeldung fragen. Das Skript richtet auf dem VPS das private Git-Repository `~/nextgiant-git/site.git` und den Checkout `~/nextgiant-git/site` ein, pusht den aktuellen Commit ohne Force und ruft dort `bash preview.sh` auf. Für Updates lokal Änderungen committen und dasselbe Skript erneut starten. Der private Weg benötigt keinen Zugang zu GitHub.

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

- Ersetze in `public/index.html` die Platzhalter für Impressum und Datenschutz durch deine geprüften Texte. Beschreibe dabei auch den tatsächlich verwendeten Mailweg, Hosting und den kurzzeitigen Missbrauchsschutz.
- Prüfe die Geschäftsangaben, das Pilotangebot, die Demos und die beiden Beispiel-PDFs.
- Prüfe die bestehenden DNS-Einträge von `nextgiant.de` und `www.nextgiant.de`. Notiere die alten Webziele für den Rückweg. Ändere beim späteren Umzug nur die Webziele. Berücksichtige vorhandene IPv6-Einträge. Lass MX, SPF, DKIM, DMARC, Verifizierungen und die übrigen Subdomains unverändert.
- Traefik muss die Docker-Labels verarbeiten und den Anwendungscontainer auf Port 8080 erreichen können. Bei einem gemeinsamen Bridge-Netz trägst du dessen exakten Namen ein. Bei Traefik im Host-Netz zuerst die Erreichbarkeit eines geeigneten Bridge-Netzes und die Docker-Provider-Konfiguration prüfen. Für einen reinen File-Provider oder eine zentrale TLS-Konfiguration ohne eigenen Resolver muss die Vorlage angepasst werden.
- Lege die Datei `.env` anhand von `.env.example` an. Verwende die ermittelten Namen. Der Start mit dem Traefik-Zusatz schlägt bei leeren Pflichtwerten bewusst fehl. Die Vorschau bleibt davon unabhängig.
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

## 5. Später öffentlich schalten

**Erst nach Prüfung und Freigabe.** Die folgenden Befehle aktivieren das Routing für die echte Domain und den Direktversand. Beende vorher die interne Vorschau. Die Web-DNS-Einträge müssen für die Zertifikatsausstellung zum VPS passen. Die Dateien in dieser Version enthalten noch Platzhalter.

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
