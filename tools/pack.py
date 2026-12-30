"""Copies only what the app needs into dist/, ready for any web host. Nothing is uploaded.

    python3 tools/pack.py            makes dist/ (put the contents of this folder on the host) and dist.zip (the same, for hosts that take one file)

Works as it is on GitHub Pages, Netlify and Cloudflare Pages, also inside a sub-folder. The host must use https.
"""
import json, os, re, shutil, subprocess, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); out = os.path.join(root, "dist"); subprocess.run([sys.executable, os.path.join(root, "tools/offline.py")], check=True)
files = json.loads(re.search(r"const FILES = (\[.*?\]);", open(os.path.join(root, "sw.js")).read()).group(1)) + ["sw.js", "vendor/LICENSES.txt", "shared/fonts/OFL.txt"]
for f in files:      # an address that starts with / would break inside a sub-folder
    if f.endswith((".js", ".html", ".css", ".webmanifest")) and not f.startswith("vendor/"):
        for bad in re.findall(r"""(?:src|href|from|import|url|fetch)\s*[=(:]?\s*["'(](/(?!/)[^"')]*)""", open(os.path.join(root, f), encoding="utf-8").read()): sys.exit(f"{f} uses the address {bad}, which only works at the top of a site")
if os.path.isdir(out): shutil.rmtree(out)
for f in files: os.makedirs(os.path.dirname(os.path.join(out, f)), exist_ok=True); shutil.copyfile(os.path.join(root, f), os.path.join(out, f))
open(os.path.join(out, ".nojekyll"), "w").close()      # GitHub Pages: serve the files as they are
open(os.path.join(out, "_headers"), "w").write("/*\n  Cross-Origin-Opener-Policy: same-origin\n  Cross-Origin-Embedder-Policy: require-corp\n  Cross-Origin-Resource-Policy: same-origin\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n")      # Netlify and Cloudflare Pages: several processor cores from the first visit
shutil.make_archive(out, "zip", out); print(f"dist/ is ready: {len(files)} files, {sum(os.path.getsize(os.path.join(out, f)) for f in files) / 1e6:.1f} MB")
