#!/usr/bin/env python3
"""Serves the Sooi app from this folder. Needs nothing but Python.

    python3 server.py               open http://localhost:8795 on this Mac
    python3 server.py --lan         also reachable from a phone on the same Wi-Fi (photos and counting work; offline and install need https)

A more natural Indian voice for "Read aloud": set SARVAM_API_KEY to your own key before starting. Only the
sentence to be read
is sent to Sarvam, never a photo or a name. Without a key the phone's own voice reads it.

The two extra headers let the counter use several processor cores.
"""
import argparse, base64, collections, functools, http.server, json, os, posixpath, socket, threading, urllib.error, urllib.request
from urllib.parse import unquote, urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
HIDE = ("/model/", "/data/", "/tests/__pycache__", "/.")
KEY, SARVAM = os.environ.get("SARVAM_API_KEY", "").strip(), os.environ.get(
    "SARVAM_URL", "https://api.sarvam.ai/text-to-speech"
)
SAID, LOCK = collections.OrderedDict(), threading.Lock()


def voice(text, lang):
    """The sentence as a WAV file from Sarvam. The last 60 sentences are kept, so playing one again costs
    nothing."""
    with LOCK:
        if (text, lang) in SAID:
            SAID.move_to_end((text, lang))
            return SAID[text, lang]
    q = urllib.request.Request(
        SARVAM,
        json.dumps(
            {
                "text": text,
                "language_code": lang + "-IN",
                "model": "bulbul:v3",
                "speaker": "priya",
                "pace": 0.95,
            }
        ).encode(),
        {"Content-Type": "application/json", "api-subscription-key": KEY},
    )
    with urllib.request.urlopen(q, timeout=6) as r:
        wav = base64.b64decode(json.load(r)["audios"][0])
    with LOCK:
        SAID[text, lang] = wav
        while len(SAID) > 60:
            SAID.popitem(last=False)
    return wav


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".wasm": "application/wasm",
        ".onnx": "application/octet-stream",
        ".webmanifest": "application/manifest+json",
        ".woff2": "font/woff2",
    }

    def end_headers(self):
        for k, v in (
            ("Cross-Origin-Opener-Policy", "same-origin"),
            ("Cross-Origin-Embedder-Policy", "require-corp"),
            ("Cross-Origin-Resource-Policy", "same-origin"),
            ("Cache-Control", "no-cache"),
            ("X-Content-Type-Options", "nosniff"),
            ("Referrer-Policy", "no-referrer"),
        ):
            self.send_header(k, v)
        # this mark tells the app to ask here for a voice
        if KEY or "sooi-voice" in (self.headers.get("Cookie") or ""):
            self.send_header(
                "Set-Cookie", "sooi-voice=1; Path=/; SameSite=Strict" + ("" if KEY else "; Max-Age=0")
            )
        super().end_headers()

    def send_head(self):
        p = posixpath.normpath("/" + unquote(self.path.split("?")[0].split("#")[0]).lstrip("/")) + "/"
        # training files are not part of the app
        if any(p.startswith(h) for h in HIDE) and not (self.server.tests and p.startswith("/data/")):
            self.send_error(404)
            return None
        return super().send_head()

    def do_POST(self):
        n = (
            int(self.headers.get("Content-Length") or 0)
            if (self.headers.get("Content-Length") or "0").isdigit()
            else 0
        )
        body = self.rfile.read(n) if 0 < n <= 4096 else b""
        self.close_connection = n > 4096
        # a test page in another browser sends its results here
        if self.path == "/api/report" and self.server.tests:
            print("REPORT", body.decode("utf-8", "replace"), flush=True)
            self.send_response(204)
            return self.end_headers()
        if self.path != "/api/say":
            return self.send_error(404)
        if not KEY:
            return self.send_error(501, "No voice key set")
        # only this app's own pages may use the key
        if urlsplit(self.headers.get("Origin") or "").netloc != self.headers.get("Host"):
            return self.send_error(403)
        try:
            q = json.loads(body)
            text, lang = str(q["text"]).strip(), q["lang"]
        except (ValueError, KeyError, TypeError):
            return self.send_error(400)
        if not 0 < len(text) <= 600 or lang not in ("en", "hi"):
            return self.send_error(400)
        try:
            wav = voice(text, lang)
        except (OSError, ValueError, KeyError, IndexError, TypeError) as e:
            print("The voice service did not answer:", getattr(e, "code", type(e).__name__), flush=True)
            return self.send_error(502)
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(wav)))
        self.end_headers()
        self.wfile.write(wav)

    def list_directory(self, path):
        self.send_error(404)

    def log_message(self, f, *a):
        pass


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--port", type=int, default=8795)
    a.add_argument("--lan", action="store_true")
    a.add_argument("--tests", action="store_true", help="also serve data/ for the test page")
    a = a.parse_args()
    # a class full of phones opening it at the same moment
    http.server.ThreadingHTTPServer.request_queue_size = 128
    s = http.server.ThreadingHTTPServer(
        ("0.0.0.0" if a.lan else "127.0.0.1", a.port), functools.partial(Handler, directory=HERE)
    )
    s.tests = a.tests
    print(f"Sooi is at http://localhost:{a.port}", "(Sarvam voice on)" if KEY else "", flush=True)
    if a.lan:
        q = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            q.connect(("10.255.255.255", 1))
            print(f"On your phone, same Wi-Fi: http://{q.getsockname()[0]}:{a.port}", flush=True)
        except OSError:
            pass
    s.serve_forever()
