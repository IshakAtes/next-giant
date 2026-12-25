"""Local smoke tests. All SMTP calls are mocked."""
import ssl
import unittest
from unittest.mock import patch
from aiohttp.test_utils import AioHTTPTestCase
import server

HEADERS = {"Origin": "https://nextgiant.de", "Host": "nextgiant.de"}
DATA = dict(name="Max Mustermann", company="Muster & Co.", email="max+test@example.org",
            topic="Aufträge & Dokumente", message="Aufträge erfassen?\nZweite Zeile", website="")


class Preview(AioHTTPTestCase):
    async def get_application(self):
        return server.make_app()

    async def test_files(self):
        for path in ["/"] + ["/" + name for name in sorted(server.ALLOWED)]:
            async with self.client.get(path) as r:
                self.assertEqual(r.status, 200, path)
                self.assertIn("noindex", r.headers["X-Robots-Tag"])
                self.assertGreater(len(await r.read()), 0)
        for path in ["/server.py", "/compose.yaml", "/.env", "/secrets/smtp_password"]:
            async with self.client.get(path) as r:
                self.assertEqual(r.status, 404, path)

    async def test_preview(self):
        async with self.client.get("/healthz") as r:
            self.assertEqual(await r.json(), {"ok": True})
        async with self.client.get("/api/contact") as r:
            self.assertEqual(await r.json(), {"enabled": False})
        async with self.client.post("/api/contact", json=DATA, headers=HEADERS) as r:
            self.assertEqual(r.status, 503)


class Contact(AioHTTPTestCase):
    async def get_application(self):
        return server.make_app(password="example-only", behind_proxy=True)

    async def asyncSetUp(self):
        mock = patch("server.smtplib.SMTP_SSL")
        self.addCleanup(mock.stop)
        self.smtp = mock.start()
        self.session = self.smtp.return_value
        await super().asyncSetUp()

    async def post(self, data=DATA, headers=HEADERS):
        async with self.client.post("/api/contact", json=data, headers=headers) as r:
            await r.read()
            return r.status

    async def test_mail(self):
        async with self.client.get("/api/contact") as r:
            self.assertEqual(await r.json(), {"enabled": True})
        self.assertEqual(await self.post(), 200)
        self.assertEqual(self.smtp.call_args.args, ("smtp.hostinger.com", 465))
        self.assertEqual(self.smtp.call_args.kwargs["context"].verify_mode, ssl.CERT_REQUIRED)
        self.assertTrue(self.smtp.call_args.kwargs["context"].check_hostname)
        self.session.login.assert_called_once_with(server.OFFICE, "example-only")
        self.session.send_message.assert_called_once()
        mail = self.session.send_message.call_args.args[0]
        self.assertEqual(mail["Reply-To"], DATA["email"])
        self.assertEqual(mail["To"], server.OFFICE)
        self.assertEqual(self.session.send_message.call_args.kwargs["to_addrs"], [server.OFFICE])
        self.assertIn(DATA["message"], mail.get_content())
        self.assertIn(DATA["topic"], mail["Subject"])

    async def test_failure(self):
        self.session.login.side_effect = OSError("no smtp")
        self.assertEqual(await self.post(), 502)
        self.session.send_message.assert_not_called()

    async def test_input(self):
        for invalid in [dict(website="filled"),dict(email="x@example.org\nBcc: other@example.org"),
                        dict(email="broken"),dict(topic="unknown"),dict(name="  "),dict(company=42),
                        dict(message=4001*"a"),dict(to="other@example.org")]:
            self.assertEqual(await self.post({**DATA, **invalid}), 400)
        self.assertEqual(await self.post(headers={**HEADERS, "Origin":"https://example.org"}),403)
        self.assertEqual(await self.post(headers={**HEADERS, "Host":"example.org"}),403)
        self.assertEqual(await self.post({**DATA, "message":"x"*40000}),413)
        self.smtp.assert_not_called()

    async def test_limits(self):
        for _ in range(4):
            self.assertEqual(await self.post(), 200)
        self.assertEqual(await self.post(), 429)
        self.assertEqual(self.session.send_message.call_count, 4)
        self.assertEqual(await self.post(headers={**HEADERS, "X-Real-IP":"192.0.2.1"}), 200)


if __name__ == "__main__":
    unittest.main()
