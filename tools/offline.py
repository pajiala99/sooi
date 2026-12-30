"""Writes the list of files the phone keeps for offline use into sw.js, and names the copy after what is in them.

    python3 tools/offline.py            after any change to the app
    python3 tools/offline.py --check    says whether sw.js is up to date (used by the tests)
"""
import hashlib, os, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); keep = ("index.html", "manifest.webmanifest"); dirs = ("app", "engine", "shared", "vendor", "samples", "tag", "icons")
files = sorted([f for f in keep] + [os.path.relpath(os.path.join(d, f), root) for q in dirs for d, _, fs in os.walk(os.path.join(root, q)) for f in fs if not f.startswith(".") and f != "jsQR.js" and not f.endswith(".txt")])      # jsQR only helps the tests; licences travel with the hosted copy, not on every phone
h = hashlib.sha256()
for f in files: h.update(f.encode()); h.update(open(os.path.join(root, f), "rb").read())
sw = os.path.join(root, "sw.js"); s = open(sw).read(); logic = s[s.index("/* end of list */"):]; h.update(logic.encode())
line = f'const NAME = "sooi-{h.hexdigest()[:12]}"; const FILES = {str(files).replace(chr(39), chr(34))};\n'; new = re.sub(r'const NAME = .*\n', lambda m: line, s, count=1); size = sum(os.path.getsize(os.path.join(root, f)) for f in files) / 1e6
if "--check" in sys.argv: print("up to date" if new == s else "sw.js is old: run python3 tools/offline.py"); sys.exit(new != s)
open(sw, "w").write(new); print(f"{len(files)} files, {size:.1f} MB, {line[:34]}")
