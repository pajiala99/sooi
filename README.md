# सुई Sooi

[![ci](https://github.com/pajiala99/sooi/actions/workflows/ci.yml/badge.svg)](https://github.com/pajiala99/sooi/actions/workflows/ci.yml)

**A meter for handwork.** Women who embroider at home are often paid by the flower, and the trader names the price.
Nobody can see how many minutes a flower took.

Sooi counts them. It marks every stitch it sees in one photo of a finished flower, takes the maker's own speed from one
minute of video, and tells her the least to ask for at the legal wage. Every step can be read aloud, in Hindi or English.

### [Open Sooi](https://sooi.onrender.com) &nbsp;·&nbsp; [Three-minute tour](https://sooi.onrender.com/app/#/tour) &nbsp;·&nbsp; [One-page tech note](note/Sooi_Tech_Note.pdf)

<p align="center"><a href="https://sooi.onrender.com"><img src="docs/screens/count.webp" width="78%" alt="One flower on a shawl from Punjab. White lines appear on its stitches one after another while the number climbs to 53. Below, 53 stitches at 5 a minute become 10 minutes 36 seconds, and the least to ask for is 14 rupees."></a></p>

> stitches ÷ her speed = time
> time × ₹64.83 an hour × 1.2 = the least to ask for

The shawl is real. The speed of 5 stitches a minute is a sample, so the price is a sample too.

## What you can try

It opens in a browser, on a phone or a laptop. There is nothing to install and no login, and photos stay on the device.
Each link opens the app at that step.

| | |
|---|---|
| [1. Count the stitches](https://sooi.onrender.com/app/#/tour/1) | One flower on a real shawl, one line on each stitch. A wrong line goes away with a tap |
| [2. Measure her speed](https://sooi.onrender.com/app/#/tour/2) | One minute of sewing becomes stitches a minute. The sample video is drawn |
| [3. Get the price](https://sooi.onrender.com/app/#/tour/3) | The least to ask for, read aloud. Type an offer and see what it pays for a day |
| [4. Show the trader](https://sooi.onrender.com/app/#/tour/4) | A picture with every stitch marked, which he can count himself |
| [5. See it say no](https://sooi.onrender.com/app/#/tour/5) | Threads too close to tell apart get no price |
| [6. Turn the cloth over](https://sooi.onrender.com/app/#/tour/6) | On the back each stitch is one short dash, so it counts those |
| [7. Count satin stitch](https://sooi.onrender.com/app/#/tour/7) | Draw a line around one petal, and a second network counts it thread by thread |
| [8. Open a group's orders](https://sooi.onrender.com/app/#/tour/8) | What each order really pays for a day of work. These orders are invented |
| [9. Use your own cloth](https://sooi.onrender.com/app/#/tour/9) | A kurta, a dupatta, a cushion cover. **Live camera** counts while you aim |

<p>
  <img src="docs/screens/price.jpg" width="32%" alt="The result on a phone: the least to ask for one flower, the time it took and the speed it is based on">
  <img src="docs/screens/tight.jpg" width="32%" alt="A petal sewn too tight to count: Sooi gives no price and asks for a photo of the back of the cloth">
  <img src="docs/screens/count.jpg" width="32%" alt="The count on a phone: one flower with a white line on every stitch Sooi found, and the number above it">
</p>

## How it works

```mermaid
flowchart LR
  photo["Photo of one flower"] --> net["Our own network<br/>marks each stitch,<br/>then counts a second way"]
  net --> agree{"Do the two<br/>counts agree?"}
  agree -- "yes" --> count["53 stitches"]
  agree -- "nearly" --> ask["She checks the lines"] --> count
  agree -- "no" --> refuse["No price.<br/>Photograph the back"]
  video["One minute of sewing"] --> fresh["Which stitches are new,<br/>and when each one came"] --> speed["5 a minute"]
  count --> price["time × legal wage × 1.2"]
  speed --> price --> answer["Ask for at least ₹14"]
```

All of this runs inside the phone's browser and keeps working with no internet.

- **Count.** A small network of our own (a U-Net, 843,027 parameters, 1.7 MB) gives each stitch's centre, direction, length
  and width. These become the marks. It also says how many stitches lie at each spot, which adds up to a second count.
- **Doubt.** If the two counts differ, or there is thread without a mark, Sooi asks her to check. If the count can't be
  trusted, there is no price.
- **Threads side by side.** For satin stitch she draws a line around one petal, and a second, smaller network (302,555
  parameters, 0.6 MB) counts it thread by thread. She is always asked to check those lines.
- **Live camera.** It counts while she aims. The lines stay on the stitches as her hand moves, because Sooi follows the
  cloth 20 times a second between two counts. It tells her to come closer, hold still or find more light. Nothing is
  recorded.
- **Aloud.** Tap the speaker at the top, and from then on Sooi reads every step with the phone's own voice. The button
  that goes on is always the black one, so nobody has to be able to read to use it.
- **Speed.** Sooi takes up to 26 pictures from the minute, lays them over each other, and finds which stitches are new and
  when each one came.
- **Price.** Plain arithmetic, shown on the screen. The wage is Punjab's lowest for unskilled work, ₹518.69 for a day of
  eight hours from 1 May 2026. The extra 20% follows the Ethical Trading Initiative's guide, so that slower work still
  earns it. British law
  [uses the same sum](https://www.gov.uk/minimum-wage-different-types-work/paid-per-task-or-piece-of-work-done) for fair
  pay by the piece. What was missing for handwork is the count.
- **Proof.** A marked photo for the trader, a tag for a craft shop with every stitch in its code, a record for an exporter,
  and a list for a women's group that shows what each order really pays for a day. The photo and the record carry Sooi's
  address, and the page behind a tag opens the app, so each paper can bring the next woman who embroiders.

<p><img src="docs/screens/group.jpg" width="98%" alt="The group page: six sample orders of five women, what each one pays for a day of work, and the three that pay less than the lowest legal wage"></p>

Both networks were taught only with pictures drawn by our own code ([model/synth.py](model/synth.py),
[model/petals.py](model/petals.py)), which knows where it put every stitch. We found no public photos of hand embroidery
with every stitch marked. A count she corrects is kept for teaching only if she agrees.

## How close it gets

| Tested on | Result |
|---|---|
| One real shawl, five places | 241 stitches marked, 252 by eye, 7.0% off on average. 94% of the lines are on a stitch, and 90% of the stitches have a line. Not a fair test, because settings were chosen on this shawl |
| A real daisy in satin stitch it had never seen, with a line around each petal | 8 of the 10 petals that can be counted by eye got a count, 5.5% off on average, worst 11%. The rest got no number |
| Ten photos of other people's embroidery | From the photo alone none got a price. With a line around one petal, two were counted: 36 of 37 and 36 of 38 |
| 11 pictures that must get no price | 11 refused |
| 336 clear photos drawn by our own code, never used before | 286 priced. 5.0% off on patterns like the shawl, 12.7% on others |
| 30 one-minute videos drawn by our own code | Her speed was 2.7% off on average, worst 16% |
| A browser slowed down to the speed of a ₹9,000 phone | One flower in 5 to 9 seconds, a one-minute video in 25 to 39. This is an estimate, not a real phone |

"By eye" means marked on enlarged photos by an AI assistant. Nobody has checked those counts with the cloth in hand yet.
[NOTES.md](NOTES.md) has every figure with the command that gives it again.

**What it can't do yet**

- Right counts on real cloth come from one shawl, one daisy and four small pieces. Other embroidery mostly gets no price.
- It reads straight stitches that can be seen one by one. Not chain stitch, knots or beads.
- Speed has only been read from drawn videos. She can also tap once for each stitch.
- The live camera has been tested with filmed photos in Chrome, not yet on a phone over real cloth.
- The price covers her time, not thread or skill.
- No artisan has used it yet.

## Run it yourself

Python 3 is enough. There is no build step.

```bash
git clone https://github.com/pajiala99/sooi.git
cd sooi
python3 server.py
```

Then open http://localhost:8795. For a phone on the same Wi-Fi, start it with `python3 server.py --lan`.
[HOW_TO_RUN.md](HOW_TO_RUN.md) has the demo, the phone check and the steps for testing it on new cloth.

```bash
node tests/units.mjs                 # single parts
node tests/real.mjs                  # real photos. Needs: pip install -r model/requirements.txt
python3 server.py --tests            # then, in another window:
node tests/app.mjs                   # clicks through the whole app in Chrome, about a minute
python3 tools/pack.py && node tests/hosted.mjs      # the copy that goes online, then with the network cut
```

```
index.html, app/     the screens
engine/              the counter: photo, satin petal and video, and the two networks (engine/model/)
shared/              words in both languages, the price sum, storage on the phone, voice, look
tag/                 the page a shopper sees after scanning a tag
samples/             photos and a drawn video to try
site/                the front page
model/               draws the training pictures and teaches the networks. The app never needs it
tests/               every test named in NOTES.md
data/real/           the real test photos and who made them
note/                the technical note and the script that writes it
tools/               packs the app for a web host
render.yaml          puts it online as a static site on Render
```

## Credits

The sample photos are by Kritzolina, Anastasiya Lvova and Sheebamadanloewinger, from Wikimedia Commons, CC BY-SA 4.0,
cropped. [data/real/SOURCES.md](data/real/SOURCES.md) lists every picture. The networks run on ONNX Runtime Web (MIT),
the tag uses QR Code Generator by Kazuhiko Arase (MIT), and the fonts are Inter and Newsreader (SIL Open Font License).

## Team Lightfos

**Aahuti Chawla**, **Hardik Pajiala** and **Daksh Sharma**, Thapar Institute of Engineering and Technology, Patiala.
Built for Bharat AI Launchpad 2027 (Track 3, Unorganised Sector), and shortlisted for its prototype round in December 2026.

---

**Hardik Pajiala** · [LinkedIn](https://linkedin.com/in/hardik-pajiala) · [Portfolio](https://pajiala99.github.io) · [GitHub](https://github.com/pajiala99)
