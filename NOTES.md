# Notes on how Sooi works and how it was tested

The [README](README.md) says what Sooi is. This page is for anyone who wants to check a figure or change the code.

## What we measured

| What | Result | Run it again |
|---|---|---|
| Real shawl, five places | 241 marked, 252 by eye, average miss 7.0%. Settings were chosen on this shawl, so it is not a fair test | `node tests/real.mjs` |
| Back of the same shawl, three places | by eye 48, 59 and 122. Sooi 53, 57 and 97, and it asks to check the first two | `tests/wide.html?set=back` (needs the internet) |
| A larger piece of the same back, now a sample in the app | 221 dashes, marked one by one by eye before Sooi saw the picture. At first Sooi found 251, because it also marked the pattern printed on the cloth. Since version 10 it leaves print out, and finds 225. Inside a line around the diamond in the middle: 124 by eye, Sooi 134. With twelve lines drawn a little differently it was 2% to 11% over. The rule was made while looking at this picture, so this is not a fair test | `tests/shawl-back.json`, `tests/app.html?only=papers,back` |
| A daisy in satin stitch by another maker, also a sample in the app now. Sooi had never seen this flower, only one petal of another flower in the same photo. It was counted by eye first | The threads of 10 of its 15 petals can be counted by eye. With a line around each petal Sooi counted 8 of the 10, 5.5% off on average, worst 11%. The other two, and the five nobody can count, got no number. With rougher lines, as a hand draws them, 19 of 32 tries on those 8 petals gave a number, 7% off on average, never more than 13%. The other seven petals got no number in any of 28 tries | `tests/daisy.json`, `tests/app.html?only=side,parts` |
| Ten photos of other people's work, kept shut until the counter was final | First look, with version 5: nine got no price, and four of them must never get one. The tenth, a petal of fine satin stitch, was priced with 10 stitches marked of about 39. That led to the check for thread without marks. With versions 9 and 10 a photo alone still gives no price for any of the ten. With a line drawn around the petal, two satin petals are counted: 36 of 37 and 36 of 38 by eye. The other eight get no price | `tests/wide.html?set=sealed` (needs the internet) |
| Middle flower picked out whole from the photo | 4 of 4, 6.1% off on average | same |
| Pictures that must get no price | 11 of 11 refused. Five are real photos (packed stitches twice, people sewing twice, a whole shawl from too far away), six are other things (print, stripes, wood grain, plain weave, a screen, number displays) | same |
| 240 drawn photos never used for any setting | clear 168: price for 147, average miss 5.0%, 3 of them more than a quarter wrong. Like satin 24: price for 21, 14.0%, 2 more than a quarter wrong. Too far 24: price for 13, 10.9%. Out of focus 24: all refused | `cd model && python3 photos.py ../data/fresh4 240 1100000`, then `PHOTOS=data/fresh4 node tests/count.mjs` |
| 240 harder drawn photos, also never used: round flowers, loose shiny thread, woven squares, backs | clear 168: price for 139, average miss 12.7%, 20 of them more than a quarter wrong, and it asked to check 15 of those 20. Like satin 24: price for 18, 17.1%. Too far 24: price for 13, 15.8%. Out of focus 24: 23 refused, one priced and far too low. Another 480 photos, counted with version 9, gave nearly the same: over all clear ones 9.2% off, now 8.7% | `cd model && python3 photos.py ../data/wide4 240 1200000 new`, then `PHOTOS=data/wide4 node tests/count.mjs` |
| 152 drawn petals of satin stitch with a line around each, never used for any setting | in 135 the threads can be told apart by eye: price for 99, average miss 11.3%, 10 of them more than a quarter wrong. Version 8 priced 108 and missed by 22.4%, 37 more than a quarter wrong. In the other 17 the threads can't be told apart, and 10 still got a price, 23% off | `cd model && python3 petals.py ../data/petals2 160 500000`, then `node tests/ridges.mjs data/petals2` |
| 15 drawn one-minute videos made after everything was final | her speed 4.1% off on average in Chrome, worst 19.1%. In Safari's engine 2.8%, worst 16.2% (seeds 66 to 80) | `cd model && python3 sewing.py ../data/video/v66.mp4 --seed 66 --vary`, then `tests/video.html?v=66,67,68`. `tests/frames.html?v=66` shows whether a browser hands over the right picture after a jump |
| Fourteen real sewing videos by other people, from Wikimedia Commons. None is a phone resting over the cloth for a minute: they are cut from several scenes, move about, or show a machine | no speed for any of them. Version 8 still gave two of them a made-up speed. Now a video whose pictures Sooi would refuse as photos gives none | by hand in the browser, 28 December |
| Speed on a MacBook with an M4 | one flower 0.5 s, one-minute video about 5 s in Chrome | `tests/phone.html` |
| New stitches told from old ones, on made-up cloths | the exact number in 57 of 60 | `node tests/align.mjs` |
| The live camera | On a film of the sample shawl, made from the photo with the small movements of a hand, it says 51 to 53 stitches; the photo gives 53. The first number stands after about a second, then one look takes 0.1 to 0.2 s on a MacBook with an M4. The lines were never more than 0.5% of the picture away from where the cloth really was, usually 0.03%, with moves of up to 5% of the picture from one look to the next. Not tried on a phone yet | `node tests/app.mjs live` and `node tests/units.mjs` go through the same things with a drawn picture in place of the camera |
| The whole app, clicked through | 209 checks in Chrome, also with long names, big numbers and screens from 320 to 1280 pixels wide, and 49 small checks of single parts. All 209 also pass in Safari's engine, run on a Mac and not on an iPhone | `node tests/app.mjs` (Chrome, about a minute) or `tests/app.html` in any browser, `node tests/units.mjs` |
| Printing the record and six tags | one A4 page each, in both languages. Apple's barcode reader reads the code from the page. Printed to PDF, not on paper | `node tests/print.mjs en` |
| The packed copy on a plain web host with a browser that has never seen it, then with the host switched off and no network | the front page shows the same count as the app, every link on it works, and the app opens, counts, refuses, gives a price, reads a satin petal and a video, and asks nothing from any other address | `python3 tools/pack.py`, then `node tests/hosted.mjs` |

"Drawn" means pictures made by our own code. They show that the code works, not how it does on real cloth.

"By eye" means counted on enlarged photos. An AI assistant (Claude) marked those stitches, and nobody has checked them with the cloth in hand yet. The marks are in `data/real/eye.json`, `tests/daisy.json` and `tests/shawl-back.json`.

## How it works inside

- `engine/` is the counter. `counter.js` starts a worker, `count.js` finds the right zoom, runs the model piece by piece, turns its answer into marks, leaves out a pattern printed on the cloth, groups them into flowers and decides whether to trust the count. All limits are in `RULES` at the top. The longer and thinner the lines it finds, the less it is believed. Above 8 times as long as wide she is asked to check, and inside a line she drew herself only the second counter may then give a price. Above 10 the first one gives none anywhere. `ridges.js` is the second counter, for threads side by side: it follows the threads of the part she drew around, lays them into a straight strip, and lets the second model find each one. It does this in nine sizes, and the sizes that agree win. Its limits are in `ROWS`, and when to believe it is in `TRUST`. Where the first model sees no stitches there is no price, however sure the second one is, because a reel of thread or a striped cloth has threads side by side too. `video.js` and `align.js` read the speed.
- `engine/aim.js` is what the live camera works out between two counts: whether there is enough light, where the cloth has gone since the last count, and what to tell her. It follows the cloth on a grey picture of 96 by 96 pixels, with Lucas and Kanade's method. When an answer does not fit the ones before it, it waits for a second one that says the same. Its limits are in `AIM`. `app/live.js` is the screen. After each count it rests at least as long as the count took, and three times as long once the number stands, so that the phone stays cool.
- `app/` holds the screens, one file each. `board.js` is the photo with marks that every screen uses.
- `shared/` holds words in both languages (`words.js`), the price sum (`price.js`), storage on the phone (`store.js`), the voice (`say.js`), icons and look (`ui.js`, `sooi.css`).
- `tag/` is the page a shopper sees after scanning a tag. The code itself carries every stitch, so it needs no database.
- `model/` is for training only and is never served. `synth.py` draws embroidery, `train.py` trains, `export.py` writes the file the app uses, `photos.py` and `sewing.py` draw test photos and videos, `refuse.py` works out when to refuse. `petals.py`, `rows.py`, `trust.mjs` and `trust.py` do the same four jobs for the second model: draw, teach, and work out when to believe it.
- The drawn pictures (`data/` and `model/out/`, about 25 GB) are not on GitHub. The commands in the table draw the same ones again.
- `data/real/originals/` has the two photos from Wikimedia Commons that the new samples were cut from. The place where the daisy was photographed was stored inside its file. It was taken out, here and in the sample.
- `site/` is the front page that visitors meet first. Its pictures, and the 53 lines on the flower, are taken from the running app by `tools/front.mjs`, so they can't differ from what the app does.
- `app/tour.js` is the three-minute tour: nine steps, each drawn above the real screen.
- A first visit loads what the first count needs before anything else. `tools/offline.py` writes that order into `sw.js`, and into `index.html` which modules to fetch at once. The worker asks for the model before it loads the runtime, and a model of 65 bytes wakes the runtime in the meantime. On a host with the live one's delay and 1.5 MB a second, the first count stands 2 seconds after the tap on the front page, or 4 seconds after opening the tour's address. Before this it took 9.
- No framework and no build step. After changing any app file run `python3 tools/offline.py`, or `python3 tools/pack.py` to make the copy for hosting. After changing the model or a limit, raise `VERSION` in `engine/counter.js`.

To teach it with more drawn pictures (about 5 GB on disk and half an hour on a MacBook with an M4 for 24,000):

```bash
cd model
python3 synth.py 24000 out/more 20000000
python3 synth.py 800 out/check 9500000
python3 train.py --data out/more --val out/check --start counter.pt --epochs 4 --lr 1e-3 --out out/new.pt
python3 export.py out/new.pt out/new.onnx
node ../tests/real.mjs out/new.onnx
```

Nothing in the app changes until you copy `out/new.onnx` over `engine/model/counter.onnx` and raise `VERSION` in `engine/counter.js`. First run every test above, and keep the new one only if the real photos did not get worse. Averaging weights has helped both times. The one in the app is a third each of `out/counter_round3.pt`, `out/net4.pt` and `out/net5.pt`. Try the videos too (`tests/video.html`), not only photos: one model that was good on photos was 23% off on a video.

The second model is taught the same way, with `rows.py`. Each file says at the top how it is used.

## Known weak points

- On photos of other people's embroidery it mostly gives no price. We tried 12 places from Wikimedia Commons where the stitches can be counted by eye (phulkari wheels, kantha leaves, satin petals, a daisy, loops). With a line drawn around the shape it counts four: a gold phulkari square, 27 of 29, and three petals, 37 of 40, 36 of 37 and 36 of 38. Without a line it counts only the gold square. The rest get no price. On the daisy that is now a sample it counts 8 petals of 10. The other photos were only looked at in the browser, nothing was kept. The threads there are often under 5 pixels wide or lie packed side by side.
- Threads side by side: the second counter was taught on drawn petals only. On real cloth it has been about right on eleven petals from the web, all by one maker, and it has never seen fine bagh work. That is why it always asks her to check the lines, and works only where she draws a line herself.
- Silk packed tight, as in fine bagh work, will mostly be refused. That is honest, but it is also a lot of real phulkari. The back of the cloth is the answer to it, and it has been tried on only one shawl. On three places there it was 10% over, 3% under and 20% under.
- A pattern printed or traced on the cloth is left out only if the cloth has a colour and the print is a darker shade of it. On white or grey cloth the marks on it stay, and she has to take them away. The other way round, stitches in a darker shade of the cloth can be left out with it if the photo is unclear. When marks were left out, the app always asks her to check.
- The check for thread without marks goes by colour. Where thread and cloth have nearly the same colour, as in white on white, it can't tell and says nothing.
- Loop stitches (chain stitch, lazy daisy) are not counted rightly. It is made for straight stitches. Cotton sewn with two or three strands can show two or three lines on one stitch. For threads side by side the app asks about that. For other stitches she has to take the extra lines away.
- Two errors in our own drawings were found on 27 December. Along some edges of the pictures the cloth was mirrored, and the stitches there had no mark. And between 4 and 9 in 100 of the teaching pictures, those with very smooth or blurred thread, carried no marks at all though most of their stitches can be counted. Both are fixed, the test photos were drawn again, and every figure in the table comes from after that. Older figures, such as 6.9% on drawn photos, should not be used.
- A photo that is a little blurred is counted with a warning, and the count then tends to be a few stitches low. One that is clearly out of focus gets no price. One of 48 in the newest test still slipped through: Sooi took its twelve soft petals for twelve big stitches, said 12 instead of 195, and asked to check it.
- The thread that holds a sequin or mirror is counted as a stitch.
- If a finger covers the newest stitch until the end of the video, that stitch can be missed.
- If one neighbour flower touches another of the same colour, both can be picked as one. She can draw around one with a finger.
- The live camera has never looked at real cloth. Its limits for light, speed and sharpness were set on films made from photos, and a phone's own camera may need others.
- Printing on real paper and dragging a photo onto the page were not tried by hand.
