"""Checks the voice route of server.py against a stand-in for Sarvam, so no key and no internet are needed.
python3 tests/voice.py"""

import base64, http.server, json, os, subprocess, sys, threading, time, urllib.error, urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
WAV = b"RIFF" + bytes(40)
seen = []
answer = [200]


class Fake(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        seen.append(
            (
                self.headers.get("api-subscription-key"),
                json.loads(self.rfile.read(int(self.headers["Content-Length"]))),
            )
        )
        b = json.dumps({"audios": [base64.b64encode(WAV).decode()]}).encode() if answer[0] == 200 else b"{}"
        self.send_response(answer[0])
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def log_message(self, *a):
        pass


def ask(port, body, origin=None, path="/api/say"):
    q = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}",
        body if isinstance(body, bytes) else json.dumps(body).encode(),
        {"Content-Type": "application/json", **({"Origin": origin} if origin else {})},
    )
    try:
        with urllib.request.urlopen(q, timeout=10) as r:
            return r.status, r.read(), r.headers.get("Content-Type")
    except urllib.error.HTTPError as e:
        return e.code, b"", None


f = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Fake)
threading.Thread(target=f.serve_forever, daemon=True).start()
env = {k: v for k, v in os.environ.items() if k != "SARVAM_API_KEY"}
on = subprocess.Popen(
    [sys.executable, f"{ROOT}/server.py", "--port", "8811"],
    env={**env, "SARVAM_API_KEY": "stand-in", "SARVAM_URL": f"http://127.0.0.1:{f.server_port}/"},
    stdout=subprocess.PIPE,
    text=True,
)
off = subprocess.Popen(
    [sys.executable, f"{ROOT}/server.py", "--port", "8812"], env=env, stdout=subprocess.PIPE, text=True
)
bad = 0
try:
    on.stdout.readline()
    off.stdout.readline()
    mine = "http://127.0.0.1:8811"
    hi = {"text": "हर फूल के कम से कम 13 रुपये माँगें।", "lang": "hi"}

    def check(what, ok):
        global bad
        bad += not ok
        print("pass" if ok else "FAIL", what)

    r = ask(8811, hi, mine)
    check("a Hindi sentence comes back as sound", r == (200, WAV, "audio/wav"))
    check(
        "the key and the sentence reach the service, nothing else",
        seen[0][0] == "stand-in"
        and seen[0][1]["text"] == hi["text"]
        and seen[0][1]["language_code"] == "hi-IN"
        and set(seen[0][1]) == {"text", "language_code", "model", "speaker", "pace"},
    )
    ask(8811, hi, mine)
    check("the same sentence again is not paid for twice", len(seen) == 1)
    check(
        "another website cannot use the key",
        ask(8811, hi, "http://elsewhere.example")[0] == 403 and ask(8811, hi)[0] == 403,
    )
    check(
        "a wrong language, an empty or a very long sentence and broken data are refused",
        [
            ask(8811, b, mine)[0]
            for b in (
                {"text": "x", "lang": "fr"},
                {"text": " ", "lang": "en"},
                {"text": "x" * 700, "lang": "en"},
                b"{",
                b"[]",
            )
        ]
        == [400] * 5,
    )
    check("other addresses do not take data", ask(8811, hi, mine, "/index.html")[0] == 404)
    answer[0] = 429
    check(
        "when the service is busy the app is told, and uses the phone's voice",
        ask(8811, {"text": "Hello", "lang": "en"}, mine)[0] == 502,
    )
    check("without a key the route is off", ask(8812, hi, "http://127.0.0.1:8812")[0] == 501)

    def mark(port, cookie=""):
        q = urllib.request.Request(f"http://127.0.0.1:{port}/index.html", headers={"Cookie": cookie})
        with urllib.request.urlopen(q, timeout=10) as r:
            return r.headers.get("Set-Cookie") or ""

    check(
        "with a key the app is told to ask here",
        mark(8811).startswith("sooi-voice=1") and "Max-Age" not in mark(8811),
    )
    check(
        "without one it is not, and an old mark is taken away",
        mark(8812) == "" and "Max-Age=0" in mark(8812, "sooi-voice=1"),
    )
finally:
    on.terminate()
    off.terminate()
    on.wait()
    off.wait()
    f.shutdown()
sys.exit(bool(bad))
