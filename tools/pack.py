"""Copies only what a visitor needs into dist/, ready for any web host. Nothing is uploaded.

    python3 tools/pack.py                                  dist/ (put its contents on the host) and dist.zip (the same, for hosts that take one file)
    python3 tools/pack.py --url https://your-address       the same, with the address in the page, so that a shared link shows its picture

The front page is at the top, the app in app/. Works as it is on Render (render.yaml), GitHub Pages, Netlify
and Cloudflare Pages, also inside a sub-folder. The host must use https.
"""

import argparse, os, re, shutil, subprocess, sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, "dist")
a = argparse.ArgumentParser()
a.add_argument("--url", default=os.environ.get("RENDER_EXTERNAL_URL", ""))
a = a.parse_args()
subprocess.run([sys.executable, os.path.join(root, "tools/offline.py")], check=True)
files = re.findall(
    r'"([^"]+)"',
    re.search(
        r"const FILES = \[(.*?)\];", open(os.path.join(root, "sw.js"), encoding="utf-8").read(), re.S
    ).group(1),
) + ["sw.js", "vendor/LICENSES.txt", "shared/fonts/OFL.txt"]
for f in files + ["site/index.html"]:  # an address that starts with / would break inside a sub-folder
    if f.endswith((".js", ".html", ".css", ".webmanifest")) and not f.startswith("vendor/"):
        for bad in re.findall(
            r"""(?:src|href|from|import|url|fetch)\s*[=(:]?\s*["'(](/(?!/)[^"')]*)""",
            open(os.path.join(root, f), encoding="utf-8").read(),
        ):
            sys.exit(f"{f} uses the address {bad}, which only works at the top of a site")
if os.path.isdir(out):
    shutil.rmtree(out)
copy = lambda f, to: (
    os.makedirs(os.path.dirname(os.path.join(out, to)), exist_ok=True),
    shutil.copyfile(os.path.join(root, f), os.path.join(out, to)),
)
for f in files:
    copy(f, "app/" + f)
for f in ["flower.json", "share.jpg"] + [
    "pics/" + p for p in sorted(os.listdir(os.path.join(root, "site/pics"))) if p.endswith(".jpg")
]:
    copy("site/" + f, f)
copy("note/Sooi_Tech_Note.pdf", "Sooi_Tech_Note.pdf")
page = (
    open(os.path.join(root, "site/index.html"), encoding="utf-8")
    .read()
    .replace("../note/Sooi_Tech_Note.pdf", "Sooi_Tech_Note.pdf")
    .replace("../", "app/")
)
if a.url:
    at = a.url.rstrip("/") + "/"
    page = page.replace(
        "<!-- share -->",
        f'<link rel="canonical" href="{at}">\n<meta property="og:url" content="{at}">\n<meta property="og:image" content="{at}share.jpg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">',
    )
open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(page)
# every address on the front page must lead to a file
for m in re.findall(r'(?:src|href)="((?!https?:|#)[^"]*)"', page):
    f = os.path.join(out, re.split(r"[?#]", m)[0])
    assert os.path.isfile(f) or os.path.isfile(
        os.path.join(f, "index.html")
    ), f"the front page points at {m}, which is not in dist/"
open(os.path.join(out, ".nojekyll"), "w").close()  # GitHub Pages: serve the files as they are
# Netlify and Cloudflare Pages read this file. On Render the same five are in render.yaml
open(os.path.join(out, "_headers"), "w").write(
    "/*\n  Cross-Origin-Opener-Policy: same-origin\n  Cross-Origin-Embedder-Policy: require-corp\n  Cross-Origin-Resource-Policy: same-origin\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n"
)
if not os.environ.get("RENDER"):
    shutil.make_archive(out, "zip", out)
print(
    f"dist/ is ready: the front page and {len(files)} files of the app, {sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(out) for f in fs) / 1e6:.1f} MB"
)
