"""Writes the one-page technical note and prints it to PDF with Chrome.

    python3 note/make.py                                        the note as it stands
    python3 note/make.py --link https://...                     with the prototype link on it
    python3 note/make.py --link https://... --cloths 10 --miss 8.4 --worst 15      after the test on real cloths

The words are in this file. If a test is run again, change its figure in RESULTS.
"""

import argparse, datetime, html, os, re, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CHROME = next(
    (
        p
        for p in (
            os.environ.get("CHROME"),
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            shutil.which("google-chrome"),
            shutil.which("chromium"),
        )
        if p and os.path.exists(p)
    ),
    None,
) or sys.exit("Chrome was not found. CHROME=/path/to/chrome says where it is")
a = argparse.ArgumentParser()
a.add_argument("--link", default="")
a.add_argument("--cloths", type=int, default=0)
a.add_argument("--miss", type=float)
a.add_argument("--worst", type=float)
a = a.parse_args()
if a.cloths and a.miss is None:
    sys.exit("--cloths needs --miss, the average miss in percent")
now = datetime.date.today()
day = f"{now.day} {now:%B %Y}"
link = (
    f'<a href="{html.escape(a.link)}">{html.escape(re.sub("^https?://", "", a.link).rstrip("/"))}</a>'
    if a.link
    else ""
)

RESULTS = [
    *(
        [
            (
                f"{a.cloths} real cloths it had never seen",
                f"Average miss <b>{a.miss:g}%</b> against a count by hand"
                + (f", worst {a.worst:g}%" if a.worst is not None else ""),
            )
        ]
        if a.cloths
        else []
    ),
    (
        "One real shawl",
        "Front: <b>241</b> stitches marked, <b>252</b> by eye, average miss 7.0%, and 94% of the lines are on a stitch. Back: <b>207</b> marked, <b>229</b> by eye, 11.4%. Not a fair test, because we chose settings on it",
    ),
    (
        "11 pictures to refuse",
        "<b>11 of 11</b> refused: packed stitches, too far away, people sewing, print, stripes, wood grain",
    ),
    (
        "A satin daisy it had never seen",
        "Line drawn around each petal: <b>8 of the 10</b> petals that can be counted by eye get a count, average miss <b>5.5%</b>, worst 11%. The rest get no number",
    ),
    (
        "Ten photos of other embroidery",
        "From the photo alone none gets a price, four of them rightly. With a line drawn around one petal, two satin petals are counted: 36 of 37 and 36 of 38 by eye",
    ),
    (
        "336 clear drawn photos",
        "Priced 286, average miss <b>5.0%</b> on patterns like the shawl, <b>12.7%</b> on others. 23 were more than a quarter wrong",
    ),
    (
        "144 hard drawn photos",
        "Like satin: priced 39 of 48, 15%. Too far: 26 of 48, 13%. Out of focus: <b>1 of 48</b>, far too low",
    ),
    (
        "135 drawn petals of satin stitch",
        "Line drawn around each: priced 99, average miss <b>11.3%</b>, one in ten more than a quarter wrong. The rest get no price",
    ),
    ("30 drawn one-minute videos", "Her speed was <b>2.7%</b> off on average, worst 16%"),
]
LIMITS = [
    (
        f"<b>Real cloth.</b> {a.cloths} cloths so far. That is still few."
        if a.cloths
        else "<b>Real cloth.</b> Right counts come from one shawl, one satin daisy and four small pieces seen on the web, marked by eye on enlarged photos by an AI assistant. Other embroidery mostly gets no price. Next: 10 new cloths counted by hand."
    ),
    "<b>Kinds of stitch.</b> Straight stitches that can be seen one by one, as in phulkari. Not chain stitch, knots or beads.",
    "<b>Packed stitches.</b> Mostly no price. It asks for a photo of the back, tried so far on one shawl. She can also count by tapping.",
    "<b>Two strands.</b> One stitch sewn with two strands can show as two lines. In satin stitch the app asks. Elsewhere she removes one.",
    "<b>Speed.</b> Read on drawn videos only. 14 real ones from the web, not filmed our way, got no speed. She can also tap along.",
    "<b>Live camera.</b> Tried on films made from photos, not yet on a phone held over real cloth.",
    "<b>Price.</b> The least the law allows for her time. Thread and skill are not in it.",
]
row = lambda k, v: f"<tr><th>{k}</th><td>{v}</td></tr>"
page = f"""<!doctype html><html lang="en"><meta charset="utf-8"><title>Sooi, technical note</title><style>
@font-face{{font-family:Inter;src:url(../shared/fonts/inter.woff2);font-weight:100 900}}@font-face{{font-family:Newsreader;src:url(../shared/fonts/newsreader.woff2);font-weight:200 800}}
@page{{size:A4;margin:0}}*{{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
body{{margin:0;width:210mm;height:296mm;padding:11mm 14mm 9mm;font:400 8.6pt/1.42 Inter,"Kohinoor Devanagari",sans-serif;color:#1B1A17;background:#fff;display:flex;flex-direction:column}}
header{{display:flex;align-items:center;gap:8px;border-bottom:1px solid #E7E2DA;padding-bottom:7px}}header img{{width:26px}}header b{{font:600 15pt Newsreader,serif}}header i{{font:400 11pt "Kohinoor Devanagari",sans-serif;color:#5B5750}}header span{{margin-left:auto;color:#5B5750;font-size:8.4pt}}
h1{{font:600 21pt/1.15 Newsreader,serif;letter-spacing:-.02em;margin:10px 0 3px}}h2{{font:600 11.5pt/1.2 Newsreader,serif;margin:10px 0 4px;color:#7A1F3A}}p{{margin:0 0 4px}}.by{{color:#5B5750;font-size:8.6pt}}a{{color:#7A1F3A}}
.top{{display:grid;grid-template-columns:1fr 51mm;gap:8mm}}.top img{{width:51mm;border:1px solid #E7E2DA;border-radius:6px;display:block}}
ul{{margin:0;padding:0;list-style:none}}li{{margin:0 0 3.5px;padding-left:10px;position:relative}}li:before{{content:"";position:absolute;left:0;top:.62em;width:4px;height:1.6px;background:#7A1F3A}}
table{{width:100%;border-collapse:collapse}}th,td{{text-align:left;vertical-align:top;padding:3.6px 0;border-top:1px solid #E7E2DA}}th{{font-weight:600;width:53mm;padding-right:10px}}tr:last-child>*{{border-bottom:1px solid #E7E2DA}}
.sum{{background:#4B1526;color:#fff;border-radius:7px;padding:7px 12px;margin:7px 0 0;font-size:8.7pt;white-space:nowrap}}footer{{margin-top:auto;color:#736E66;font-size:7.2pt;border-top:1px solid #E7E2DA;padding-top:5px}}
</style><body>
<header><img src="../icons/icon.svg" alt=""><b>Sooi</b><i>सुई</i><span>Technical note &nbsp;·&nbsp; Bharat AI Launchpad 2027</span></header>
<div class="top"><div>
<h1>A meter for handwork</h1><p class="by">Team Lightfos: Aahuti Chawla, Hardik Pajiala, Daksh Sharma &nbsp;·&nbsp; {day}{"<br>Prototype: " + link if link else ""}</p>
<h2>What it does</h2><p>A woman photographs one finished flower. Sooi marks every stitch it sees and counts them. One minute of video gives her own speed. From these it tells her the least to ask for at the legal wage. She shows the marked photo to the trader, who can count the lines too.</p>
<p class="sum">stitches ÷ her speed = time &nbsp;&nbsp;·&nbsp;&nbsp; time × ₹64.83 an hour × 1.2 = least to ask for</p>
<h2>Data used</h2><ul>
<li><b>To teach it:</b> 158,000 pictures drawn by our own code, which knows where it put every stitch, and 6,000 drawn petals for the second network. No real photo: we found no public set of hand embroidery with every stitch marked.</li>
<li><b>To test it:</b> real photos from Wikimedia Commons and the Met Museum, and drawn photos and videos that were never used for teaching.</li>
<li><b>From her:</b> the photo stays on the phone. A count she corrects is kept for teaching only if she agrees, and leaves the phone only if she hands it over.</li>
<li><b>Wage:</b> Punjab, unskilled work, ₹518.69 a day from 1 May 2026. The extra 20% follows the Ethical Trading Initiative's guide, so that slower work still earns it.</li></ul>
</div><div style="padding-top:12px"><img src="proof.jpg" alt="The picture she shows the trader: 53 stitches marked on one flower"></div></div>
<h2>AI model and API</h2><ul>
<li><b>Our own U-Net,</b> trained from zero on a laptop. 843,027 parameters, 1.7 MB. It runs inside the phone's browser with ONNX Runtime Web and needs no internet. One flower takes half a second on our laptop, and 5 to 9 seconds in a browser slowed down to a ₹9,000 phone.</li>
<li><b>Two counts.</b> At each spot the model gives the stitch's centre, direction, length and width, which become the marks. It also says how many stitches lie there, which adds up to a second count. If the two differ, or thread has no mark, Sooi asks her to check. If it is far off, or the photo is not sharp, there is no price.</li>
<li><b>A second, smaller network</b> (302,555 parameters, 0.6 MB) counts threads that lie side by side, as in satin stitch, when she draws a line around one petal. She is always asked to check the lines.</li>
<li><b>Live camera.</b> The first network also counts while she aims. Between two counts the app follows the cloth, so the lines stay on the stitches, and it says what to change: closer, more light, hold still.</li>
<li><b>Video.</b> The first network looks at up to 26 pictures from the minute and finds which stitches are new, and when each came.</li>
<li><b>APIs.</b> None needed. The phone's own voice reads the answer. Sarvam's Hindi voice is optional, and gets only that sentence.</li></ul>
<h2>Results so far</h2><table>{"".join(row(*r) for r in RESULTS)}</table>
<h2>Current limits</h2><ul>{"".join(f"<li>{x}</li>" for x in LIMITS)}</ul>
<footer>The picture is made by the app from its sample photo and a sample speed of 5 stitches a minute. Photo: Kritzolina, Wikimedia Commons, CC BY-SA 4.0.</footer>
</body></html>"""
src, pdf = os.path.join(HERE, "tech_note.html"), os.path.join(HERE, "Sooi_Tech_Note.pdf")
# It must be one page. If a new line makes it longer, the space between lines goes first, then the letters get
# a little smaller.
TIGHTER = [
    "",
    "li{margin-bottom:2px}th,td{padding:2.8px 0}h2{margin:7px 0 3px}",
    "li{margin-bottom:2px}th,td{padding:2.6px 0}h2{margin:7px 0 3px}body{font-size:8.4pt;line-height:1.38}",
    "li{margin-bottom:1.5px}th,td{padding:2.2px 0}h2{margin:6px 0 2px}body{font-size:8.2pt;line-height:1.35}",
]
for css in TIGHTER:
    open(src, "w").write(page.replace("</style>", css + "</style>", 1))
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(
            [
                CHROME,
                "--headless=new",
                f"--user-data-dir={t}",
                "--no-first-run",
                "--no-pdf-header-footer",
                "--allow-file-access-from-files",
                f"--print-to-pdf={pdf}",
                "file://" + src,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=60,
        )
    n = len(re.findall(rb"/Type\s*/Page[^s]", open(pdf, "rb").read()))
    if n == 1:
        break
print(
    pdf,
    f"{n} page" + ("" if n == 1 else "s: TOO LONG, it must be one page. Shorten a line in RESULTS or LIMITS"),
)
