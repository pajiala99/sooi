# How to run Sooi

Sooi runs in a browser. The app needs nothing installed but Python 3. Type all commands inside this folder.

## On a computer

```bash
python3 server.py
```

Then open http://localhost:8795 in Chrome or Safari. Stop it with Ctrl+C.

## On a phone

Put the phone and the computer on the same Wi-Fi, then:

```bash
python3 server.py --lan
```

It prints an address such as `http://192.168.1.5:8795`. Open that on the phone. Photos, counting, video, prices and papers all work. Four things need a proper https address, so they work only on the online copy: the live camera, the offline copy, "Add to Home screen", and the Share button.

If the page doesn't open, a Mac may be asking whether Python may accept connections. Allow it.

### Will this phone cope?

Open the same address with `/tests/phone.html` at the end, for example `http://192.168.1.5:8795/tests/phone.html`. In about half a minute it counts a flower, refuses a tight one, counts a drawn satin petal thread by thread, reads the drawn video and says yes or no, with the time one flower takes. Try the cheapest phone you can find, and write the time down.

## The voice

The speaker button at the top of every screen reads the step that is open. From then on each step is read by itself, until someone taps the speaker while it talks. The button that goes on is always the black one, and that is what the voice calls it.

It uses the phone's own voice, with no internet. If a phone has no Hindi voice, the app says so. On most Android phones it is added in the settings under Text-to-speech.

### A more natural Hindi voice (optional)

For Sarvam's voice, get your own key from Sarvam and start the server like this:

```bash
SARVAM_API_KEY=your-key python3 server.py
```

Only the text to be read is sent, never a photo. Don't write the key in any file.

## The online copy

https://sooi.onrender.com is a free static site on Render, set up by `render.yaml`. Render runs `python3 tools/pack.py` and serves the folder `dist`: the front page at the top and the app in `app/`. It holds no tests and no training pictures.

A push to GitHub does not change the site by itself. After a push, open the service "sooi" on Render and choose Manual Deploy, then the latest commit. If `render.yaml` itself changed, open the Blueprint "sooi" first, choose Manual sync and approve the change. That updates only the settings, so Manual Deploy is still needed. If GitHub is connected to the Render account, this step goes away.

To try the same folder here, with a browser that has never seen it and then with the network cut:

```bash
python3 tools/pack.py && node tests/hosted.mjs
```

And the real address, the same way. Every line should say pass:

```bash
SITE=https://sooi.onrender.com node tests/hosted.mjs
```

Do it by hand on a phone too: open the link, count one sample photo, switch the phone to flight mode, close the page and open it again. It should still work.

The key for Sarvam's voice stays on your own machine, so the online copy always uses the phone's voice.

## Show it in three minutes

**Three-minute tour** on the first screen walks through all of this by itself, with a short note above each screen. The same by hand:

1. **Try a sample photo**, then the first one. The marks appear one by one and the count climbs. Say: "This is a real shawl. The counter has only ever learned from pictures drawn by our own code."
2. **Add** a stitch it missed, or **Remove** a wrong one. The count changes at once. Then **The count is right**.
3. **Try a drawn sample.** It finds the new stitches in the video and says how many a minute. The video is drawn, so call it a sample. **Keep this speed**.
4. **Ask for at least** is the price. Press **Read aloud**. Type the trader's offer, say 8, and show what that pays for a day.
5. **Show the trader.** This is the picture she sends him. He can count the marks himself.
6. Go back to the sample photos and pick **Too tight to count**. Sooi gives no price and asks for a photo of the back. This is the part to be proud of. Then press **Photograph the back** and pick the picture under **No cloth with you?** It is the back of the shawl from step 1. There each stitch is one short dash. Draw a line around the diamond in the middle, and Sooi counts inside it. By eye it has 124 dashes. Sooi finds a few more and asks to check.
7. If they ask about satin stitch, pick **Satin stitch** among the sample photos. Sooi says it is too tight. Draw a line around the petal that points left, and it counts the threads one by one: 37 by eye. The three petals at the bottom get no number. Their threads can't be told apart by eye either.
8. **Group**, then **Show a sample group**: what each order really pays for a day, against the lowest legal wage.

On the online copy, turn the Wi-Fi off before step 1. It still works.

To show that nobody has to read, keep one speed first. Then put the phone on Hindi, tap the speaker at the top, open a sample photo, and go on by pressing only the black button.

With a real piece of embroidery in hand, start with the live camera on a phone, on the online copy: **Measure a flower**, then **Live camera**. Hold the phone about a hand's width above one flower. The lines and the number appear while you aim, and they stay on the cloth when the hand moves a little. Cover the flower or tilt the phone away, and it says what is wrong. **Take a photo** goes on to step 2. If a speed was saved before, the price stands next to the number.

- Too small or not sharp: no phone sees clearly from very near. Hold it higher and press the zoom button (1×) until the flower fills the corners.
- The camera of a laptop is made for faces. It works only for thick thread, held so near that the flower fills the picture.
- It asks whether it may use the camera. If someone said no by mistake, it can be changed in the browser's settings for the page.

If someone brings their own cloth:

- A big pattern: count one flower, press **Add another part**, then tap the next flower or draw around it. The parts are added up. **Undo** takes the last part away again.
- Threads side by side, as in satin stitch: draw a line around one petal with a finger. Sooi then tries to count it thread by thread and asks to check the lines. One petal at a time works best, then **Add another part**.
- Sewn with two or three strands of cotton: look at the lines on the photo. If you drew a line around threads side by side and one stitch has two lines, answer 2 to **How many lines are on one stitch?** Elsewhere take the extra lines away with **Remove**.
- It gives no price: that is meant to happen when it can't tell the stitches apart. Turn the cloth over and photograph the back.

## Test it on ten cloths

How close it gets on cloth it has never seen is the figure that matters most.

1. Find ten pieces of hand embroidery that are not in our samples: different colours, different threads, at least two phulkari.
2. For each, choose one flower. Count its stitches by hand first, twice, and write the number down before you open the app.
3. In Sooi, open **Accuracy test** and press **Test a new cloth**. (On a phone, Accuracy test is under **More**.) Take the photo, type your hand count, press **Compare**, then **Save**.
4. Do not remove a cloth because the app did badly on it.
5. The test keeps Sooi's first answer, with nothing corrected. Cotton sewn with two or three strands can come out two or three times too high there. If you use such a cloth, say so next to the result.

The page shows the average miss and keeps every cloth on the list. The mark to pass is 10% or less. If it is worse, say so and show which cloths went wrong.

Then write the result on the tech note. For ten cloths with an average miss of 8.4% and a worst of 15%:

```bash
python3 note/make.py --cloths 10 --miss 8.4 --worst 15
```

Give `--link` in the same command, or the link drops off the note again.

Photograph from straight above, about a hand's width away, in daylight, with the flower filling the frame.

## Film one real minute of sewing

No video filmed the way Sooi asks for has been tried yet, only drawn ones. One minute of anybody's running or darning stitch is enough.

1. Rest the phone on something about a hand's width above the cloth, looking straight down, so that the stitches fill the picture. Tape the cloth down or put it in a hoop.
2. Start filming with the hand out of the picture and wait five seconds. Sew for about a minute and count your stitches. Take the hand away and film five more seconds.
3. Open **My speed** and press **Choose a video**. The gold lines are the new stitches. Compare them with your count and write both numbers down.
4. If Sooi gives no speed, write that down as well. **Start one minute** lets her tap along instead.

## If something looks old or broken

The app keeps a copy of itself for offline use. After changing any file run:

```bash
python3 tools/offline.py
```

Then reload the page twice. To ignore the offline copy while working on the code, open http://localhost:8795/?nosw instead.
