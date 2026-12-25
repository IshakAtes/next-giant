"""NextGiant website and optional same-origin contact endpoint."""
import asyncio
import ipaddress
import json
import os
import re
import smtplib
import ssl
import time
from collections import deque
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
from pathlib import Path

from aiohttp import web

ROOT = Path(__file__).resolve().parent / "public"
OFFICE = "office@nextgiant.de"
ORIGINS = {"https://nextgiant.de", "https://www.nextgiant.de"}
PASSWORD_FILE = Path("/run/secrets/smtp_password")
TOPICS = {
    "Vertriebsagent", "Aufträge & Dokumente", "AI Integration",
    "Kommunikation & Service", "Interne Abläufe & Berichte",
    "Private KI & Firmenwissen", "Pilotprojekt ab 490 €", "Sonstiges Vorhaben",
}
LIMITS = {"name": 100, "company": 150, "email": 254, "topic": 80, "message": 4000}
ALLOWED = frozenset({
    "index.html", "app.js", "autochat.js", "care.js", "demos.js", "care.css",
    "demos.css", "studio.css", "style.css", "favicon.png", "wave.png",
    "muster-stromangebot.pdf", "muster-stromvertrag.pdf",
})
EMAIL = re.compile(r"[A-Za-z0-9_%+'-]+(?:\.[A-Za-z0-9_%+'-]+)*@"
                   r"(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+"
                   r"[A-Za-z]{2,63}")


def validate(data):
    if not isinstance(data, dict) or set(data) != set(LIMITS) | {"website"} or data["website"] != "":
        raise ValueError
    fields = {}
    for key, limit in LIMITS.items():
        raw = data[key]
        if not isinstance(raw, str) or not raw.strip() or len(raw) > limit:
            raise ValueError
        raw.encode("utf-8")
        if any((ord(c) < 32 or ord(c) == 127) and not
               (key == "message" and c in "\n\r\t") for c in raw):
            raise ValueError
        fields[key] = raw.strip()
    if fields["topic"] not in TOPICS or not EMAIL.fullmatch(fields["email"]):
        raise ValueError
    if len(fields["email"].split("@")[0]) > 64:
        raise ValueError
    return fields


def send_mail(fields, login, password):
    mail = EmailMessage()
    mail["Subject"] = "NextGiant – Projektanfrage – " + fields["topic"]
    mail["From"] = login
    mail["To"] = OFFICE
    mail["Reply-To"] = fields["email"]
    mail["Date"] = formatdate(localtime=False)
    mail["Message-ID"] = make_msgid(domain="nextgiant.de")
    mail.set_content(
        f"Name: {fields['name']}\nUnternehmen: {fields['company']}\n"
        f"E-Mail: {fields['email']}\nInteresse: {fields['topic']}\n\n"
        f"{fields['message']}\n"
    )
    client = smtplib.SMTP_SSL("smtp.hostinger.com", 465, timeout=9,
                              context=ssl.create_default_context())
    try:
        client.login(login, password)
        client.send_message(mail, from_addr=login, to_addrs=[OFFICE])
    finally:
        # A failed QUIT must not trigger another submission after DATA was accepted.
        try:
            client.quit()
        except (OSError, smtplib.SMTPException):
            client.close()


class Throttle:
    """Bounded, in-process sliding window for a single instance."""
    def __init__(self):
        self.events = deque()

    def expire(self):
        cutoff = time.monotonic() - 600
        while self.events and self.events[0][0] <= cutoff:
            self.events.popleft()

    def accept(self, client):
        self.expire()
        if len(self.events) >= 30 or sum(ip == client for _, ip in self.events) >= 4:
            return False
        self.events.append((time.monotonic(), client))
        asyncio.get_running_loop().call_later(601, self.expire)
        return True


def client_key(request, behind_proxy):
    value = request.remote or ""
    if behind_proxy:
        value = request.headers.get("X-Real-IP", value)
    try:
        addr = ipaddress.ip_address(value)
        return str(ipaddress.ip_network((addr, 64 if addr.version == 6 else 32), strict=False))
    except ValueError:
        return "unknown"


async def headers(request, response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; base-uri 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        "object-src 'none'; frame-ancestors 'none'; form-action 'self'; connect-src 'self'"
    )
    response.headers["Cache-Control"] = "no-store" if request.path.startswith("/api/") else "no-cache"
    if os.getenv("BEHIND_TRAEFIK") != "1":
        response.headers["X-Robots-Tag"] = "noindex, nofollow"


async def static_file(request):
    name = request.match_info.get("name", "index.html")
    if name not in ALLOWED:
        raise web.HTTPNotFound()
    return web.FileResponse(ROOT / name)


def make_app(*, password=None, login=OFFICE, behind_proxy=False):
    app = web.Application(client_max_size=32 * 1024, handler_args={"auto_decompress": False})
    app.on_response_prepare.append(headers)
    throttle = Throttle()
    capacity = asyncio.Semaphore(3)
    if not EMAIL.fullmatch(login) or not login.endswith("@nextgiant.de"):
        raise ValueError("Ungültiger SMTP-Absender")

    async def health(_):
        return web.json_response({"ok": True})

    async def status(_):
        return web.json_response({"enabled": bool(password)})

    async def contact(request):
        if not password:
            return web.json_response({"ok": False}, status=503)
        origin = request.headers.get("Origin", "")
        if origin not in ORIGINS or origin != "https://" + request.host:
            return web.json_response({"ok": False}, status=403)
        if request.content_type != "application/json" or request.headers.get("Content-Encoding"):
            return web.json_response({"ok": False}, status=415)
        if request.content_length is None or request.content_length > 32 * 1024:
            return web.json_response({"ok": False}, status=413)
        try:
            fields = validate(json.loads((await request.read()).decode("utf-8")))
        except (ValueError, RecursionError, UnicodeError):
            return web.json_response({"ok": False}, status=400)
        if capacity.locked() or not throttle.accept(client_key(request, behind_proxy)):
            return web.json_response({"ok": False}, status=429)
        async with capacity:
            try:
                await asyncio.to_thread(send_mail, fields, login, password)
            except (OSError, smtplib.SMTPException, ValueError):
                print("Kontaktformular: SMTP-Versand fehlgeschlagen.", flush=True)
                return web.json_response({"ok": False}, status=502)
        return web.json_response({"ok": True})

    app.router.add_get("/healthz", health)
    app.router.add_get("/api/contact", status)
    app.router.add_post("/api/contact", contact)
    app.router.add_get("/", static_file)
    app.router.add_get("/{name}", static_file)
    return app


if __name__ == "__main__":
    secret = None
    if os.getenv("SMTP_ENABLED") == "1":
        secret = PASSWORD_FILE.read_text(encoding="utf-8").rstrip("\r\n")
        if not secret:
            raise SystemExit("SMTP ist aktiviert, aber das Passwort fehlt.")
    web.run_app(make_app(password=secret, login=os.getenv("SMTP_LOGIN", OFFICE),
                         behind_proxy=os.getenv("BEHIND_TRAEFIK") == "1"),
                host="0.0.0.0", port=8080, access_log=None, print=None)
