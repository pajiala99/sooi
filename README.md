# सुई Sooi

[![ci](https://github.com/pajiala99/sooi/actions/workflows/ci.yml/badge.svg)](https://github.com/pajiala99/sooi/actions/workflows/ci.yml)

**A meter for handwork.**
Built by Team Lightfos for Bharat AI Launchpad 2027 (Track 3, Unorganised Sector). Shortlisted for Round 2 in December 2026.

Women who embroider at home are often paid by the flower, and the trader names the price. Nobody can see how many
minutes a flower took. Sooi can count them. She photographs one finished flower, and Sooi marks every stitch it sees.
One minute of video gives her own speed. From these two it tells her the least to ask for at the legal wage, and
reads it aloud in Hindi or English. The marked photo goes to the trader, who can count the lines too.

> stitches ÷ her speed = time
> time × ₹64.83 an hour × 1.2 = the least to ask for

<p>
  <img src="docs/screens/count.jpg" width="32%" alt="One flower on a real shawl with a white line on every stitch Sooi found, and the count above it">
  <img src="docs/screens/price.jpg" width="32%" alt="The result: the least to ask for one flower, the time it took and the speed it is based on">
  <img src="docs/screens/tight.jpg" width="32%" alt="A petal sewn too tight to count: Sooi gives no price and asks for a photo of the back of the cloth">
</p>

*The shawl is real. The speed of 5 stitches a minute is a sample, so the price is a sample too.*

<p><img src="docs/screens/group.jpg" width="98%" alt="The group page: six sample orders of five women, what each one pays for a day of work, and the three that pay less than the lowest legal wage"></p>

*What each order of a women's group really pays for a day. The group and its orders are invented and marked SAMPLE.*

## Run it

Python 3 is enough. There is nothing to install and no build step.

```bash
git clone https://github.com/pajiala99/sooi.git
cd sooi
python3 server.py
```

Open http://localhost:8795 and press **Try a sample photo**. For a phone on the same Wi-Fi start it with
`python3 server.py --lan`. [HOW_TO_RUN.md](HOW_TO_RUN.md) has the three-minute demo, the phone check and the steps for
testing it on new cloth.

## How it works

1. **Count.** A small network of our own (a U-Net, 843,027 parameters, 1.7 MB) runs inside the phone's browser and
   needs no internet. At each spot it gives a stitch's centre, direction, length and width, which become the marks.
   It also says how many stitches lie there, which adds up to a second count.
2. **Doubt.** If the two counts differ, or there is thread without a mark, Sooi asks her to check. If the count can't
   be trusted there is no price. It asks for a photo of the back of the cloth, where each stitch leaves one short dash.
3. **Threads side by side.** For satin stitch she draws a line around one petal, and a second, smaller network
   (302,555 parameters, 0.6 MB) counts it thread by thread. She is always asked to check those lines.
4. **Speed.** From one minute of video Sooi looks at up to 26 pictures, lays them over each other, and finds which
   stitches are new and when each one came.
5. **Price.** Plain arithmetic, shown on the screen. The wage is Punjab's lowest for unskilled work, ₹518.69 for a day
   of eight hours from 1 May 2026. The extra 20% is there so that slower work still earns it.
6. **Proof.** A marked photo for the trader, a tag for a shop with every stitch in its code, a record for an exporter,
   and a list for a women's group that shows what each order really pays for a day.

Photos stay on her phone. A count she corrects is kept for teaching only if she agrees.

Both networks were taught only with pictures drawn by our own code ([model/synth.py](model/synth.py),
[model/petals.py](model/petals.py)), which knows where it put every stitch. We found no public photos of hand embroidery
with every stitch marked.

## What we measured

| Tested on | Result |
|---|---|
| One real shawl, five places | 241 stitches marked, 252 counted by eye, 7.0% off on average. Not a fair test, because settings were chosen on this shawl |
| A real daisy in satin stitch it had never seen, with a line around each petal | 8 of the 10 petals that can be counted by eye got a count, 5.5% off on average, worst 11%. The rest got no number |
| Ten photos of other people's embroidery | From the photo alone none got a price. With a line around one petal, two were counted: 36 of 37 and 36 of 38 |
| 11 pictures that must get no price | 11 refused |
| 336 clear photos drawn by our own code, never used before | 286 priced. 5.0% off on patterns like the shawl, 12.7% on others |
| 15 one-minute videos drawn by our own code | Her speed was 4.1% off on average, worst 19% |

Counts by eye were made on enlarged photos, not with the cloth in hand. [HANDOFF.md](HANDOFF.md) has every figure with
the command that gives it again, and the one-page [technical note](note/Sooi_Tech_Note.pdf) sums it up.

## What it can't do yet

- Right counts on real cloth come from one shawl, one daisy and four small pieces. Other embroidery mostly gets no price.
- It reads straight stitches that can be seen one by one. Not chain stitch, knots or beads.
- Speed has only been read from drawn videos. She can also tap once for each stitch.
- The price covers her time, not thread or skill.
- No artisan has used it yet.

## What is where

```
index.html, app/     the screens
engine/              the counter: photo, satin petal and video, and the two networks (engine/model/)
shared/              words in both languages, the price sum, storage on the phone, voice, look
tag/                 the page a shopper sees after scanning a tag
samples/             photos and a drawn video to try
model/               draws the training pictures and teaches the networks. The app never needs it
tests/               every test named in HANDOFF.md
data/real/           the real test photos and who made them
note/                the technical note and the script that writes it
tools/               packs the app for a web host
```

## Tests

```bash
node tests/units.mjs                 # single parts
node tests/real.mjs                  # real photos. Needs: pip install -r model/requirements.txt
python3 server.py --tests            # then, in another window:
node tests/app.mjs                   # clicks through the whole app in Chrome, about a minute
python3 tools/pack.py && node tests/hosted.mjs      # the packed copy, then with the network cut
```

## Credits

The sample photos are by Kritzolina, Anastasiya Lvova and Sheebamadanloewinger, from Wikimedia Commons, CC BY-SA 4.0,
cropped. [data/real/SOURCES.md](data/real/SOURCES.md) lists every picture. The networks run on ONNX Runtime Web (MIT),
the tag uses QR Code Generator by Kazuhiko Arase (MIT), and the fonts are Inter and Newsreader (SIL Open Font License).

## Team

**Aahuti Chawla**, **Hardik Pajiala** and **Daksh Sharma**, Thapar Institute of Engineering and Technology, Patiala.

---

**Hardik Pajiala** · [LinkedIn](https://linkedin.com/in/hardik-pajiala) · [Portfolio](https://pajiala99.github.io) · [GitHub](https://github.com/pajiala99)
