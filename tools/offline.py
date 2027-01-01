"""Writes the list of files the phone keeps for offline use into sw.js, first the ones the first count needs,
and names the copy after what is in them.
Writes into index.html which modules the browser should fetch at once, instead of finding them one after
another.

    python3 tools/offline.py            after any change to the app
    python3 tools/offline.py --check    says whether both are up to date (used by the tests)
"""

import hashlib, os, re, sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
keep = ("index.html", "manifest.webmanifest")
dirs = ("app", "engine", "shared", "vendor", "samples", "tag", "icons")
read = lambda f: open(os.path.join(root, f), "rb").read()


def needs(f, seen):  # a module and every module it loads
    if f in seen:
        return seen
    seen.append(f)
    for m in re.findall(r'(?:from|import)\s*"(\.[^"]+)"', read(f).decode()):
        needs(os.path.normpath(os.path.join(os.path.dirname(f), m)), seen)
    return seen


start = []
for f in ("app/main.js", "app/tour.js", "app/measure.js", "app/home.js"):
    needs(f, start)
first = [
    "vendor/ort-wasm-simd-threaded.wasm",
    "engine/model/counter.onnx",
    "index.html",
    "shared/sooi.css",
    *start,
    "engine/counter.worker.js",
    "vendor/ort.wasm.min.js",
    "vendor/ort-wasm-simd-threaded.mjs",
    "samples/flower-1.jpg",
    "shared/fonts/inter.woff2",
    "shared/fonts/newsreader.woff2",
]
# jsQR only helps the tests; licences travel with the hosted copy, not on every phone
rest = sorted(
    [f for f in keep]
    + [
        os.path.relpath(os.path.join(d, f), root)
        for q in dirs
        for d, _, fs in os.walk(os.path.join(root, q))
        for f in fs
        if not f.startswith(".") and f != "jsQR.js" and not f.endswith(".txt")
    ]
)
assert set(first) <= set(rest), set(first) - set(rest)
files = first + [f for f in rest if f not in first]
page = read("index.html").decode()
links = "".join(f'\n    <link rel="modulepreload" href="{f}" />' for f in start[1:])
new_page = re.sub(r'(\s*<link rel="modulepreload"[^>]*>)+', lambda m: links, page, count=1)
h = hashlib.sha256()
for f in files:
    h.update(f.encode())
    h.update(new_page.encode() if f == "index.html" else read(f))
s = read("sw.js").decode()
h.update(s[s.index("/* end of list */") :].encode())
name = f"sooi-{h.hexdigest()[:12]}"
names = "".join(f'  "{f}",\n' for f in files)
head = f'const NAME = "{name}";\nconst FILES = [\n{names}];\nconst FIRST = {len(first)};\n'
new = re.sub(r"const NAME = .*?const FIRST = \d+;\n", lambda m: head, s, count=1, flags=re.S)
size = sum(os.path.getsize(os.path.join(root, f)) for f in files) / 1e6
if "--check" in sys.argv:
    ok = new == s and new_page == page
    print("up to date" if ok else "sw.js or index.html is old: run python3 tools/offline.py")
    sys.exit(not ok)
for f, text in (("sw.js", new), ("index.html", new_page)):
    open(os.path.join(root, f), "w", encoding="utf-8").write(text)
print(f"{len(files)} files, {size:.1f} MB, {name}")
