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

It prints an address such as `http://192.168.1.5:8795`. Open that on the phone. Photos, counting, video, prices and papers all work. Three things need a proper https address, so they start working only once the app is hosted: the offline copy, "Add to Home screen", and the Share button.

If the page doesn't open, a Mac may be asking whether Python may accept connections. Allow it.

### Will this phone cope?

Open the same address with `/tests/phone.html` at the end, for example `http://192.168.1.5:8795/tests/phone.html`. In about half a minute it counts a flower, refuses a tight one, counts a drawn satin petal thread by thread, reads the drawn video and says yes or no, with the time one flower takes. Do this on the cheapest phone you can find before the online meeting, and write the time down: the jury may ask.

## A more natural Hindi voice (optional)

**Read aloud** uses the phone's own voice, with no internet. For Sarvam's voice, get your own key from Sarvam and start the server like this:

```bash
SARVAM_API_KEY=your-key python3 server.py
```

Only the sentence to be read is sent, never a photo or a name. Don't write the key in any file.

## Put it online (only when you decide to)

The organisers want a link by 8 January, and the jury opens it on their own machines. Nothing is online yet.

```bash
python3 tools/pack.py
```

This makes the folder `dist`, which holds only the app: no training pictures, no tests, no names. Put the contents of `dist` on any host that gives an https address.

- Without GitHub: sign in at netlify.com first, then drag the `dist` folder onto https://app.netlify.com/drop . Sign in first, or the link may stop working after a while.
- With GitHub Pages: put the contents of `dist` in a repository and switch on Pages. This makes the app's code public.

Then let your computer try the link. It visits it with an empty browser, cuts the network and uses the app again. Every line should say pass:

```bash
SITE=https://your-address/ node tests/hosted.mjs
```

Do the same by hand on a phone: open the link, count one sample photo, switch the phone to flight mode, close the page and open it again. It should still work. Last, put the link on the tech note:

```bash
python3 note/make.py --link https://your-address
```

The key for Sarvam's voice stays on your own machine, so the online copy always uses the phone's voice.

## Show it in three minutes

1. **Try a sample photo**, then the first one. The marks appear one by one and the count climbs. Say: "This is a real shawl. The counter has only ever learned from pictures drawn by our own code."
2. **Add** a stitch it missed, or **Remove** a wrong one. The count changes at once. Then **The count is right**.
3. **Try a drawn sample.** It finds the new stitches in the video and says how many a minute. The video is drawn, so call it a sample. **Keep this speed**.
4. **Ask for at least** is the price. Press **Read aloud**. Type the trader's offer, say 8, and show what that pays for a day.
5. **Show the trader.** This is the picture she sends him. He can count the marks himself.
6. Go back to the sample photos and pick **Too tight to count**. Sooi gives no price and asks for a photo of the back. This is the part to be proud of. Then press **Photograph the back** and pick the picture under **No cloth with you?** It is the back of the shawl from step 1. There each stitch is one short dash. Draw a line around the diamond in the middle, and Sooi counts inside it. By eye it has 124 dashes. Sooi finds a few more and asks to check.
7. If they ask about satin stitch, pick **Satin stitch** among the sample photos. Sooi says it is too tight. Draw a line around the petal on the far left, and it counts the threads one by one: 37 by eye. The three petals at the bottom get no number. Their threads can't be told apart by eye either.
8. **Group**, then **Show a sample group**: what each order really pays for a day, against the lowest legal wage.

Turn the Wi-Fi off before step 1 if the app is hosted. It still works.

If someone brings their own cloth:

- A big pattern: count one flower, press **Add another part**, then tap the next flower or draw around it. The parts are added up. **Undo** takes the last part away again.
- Threads side by side, as in satin stitch: draw a line around one petal with a finger. Sooi then tries to count it thread by thread and asks to check the lines. One petal at a time works best, then **Add another part**.
- Sewn with two or three strands of cotton: look at the lines on the photo. If you drew a line around threads side by side and one stitch has two lines, answer 2 to **How many lines are on one stitch?** Elsewhere take the extra lines away with **Remove**.
- It gives no price: that is meant to happen when it can't tell the stitches apart. Turn the cloth over and photograph the back.

## Test it on ten cloths (please do this before 8 January)

This is the one number the jury will ask for, and only you can get it.

1. Find ten pieces of hand embroidery that are not in our samples: different colours, different threads, at least two phulkari.
2. For each, choose one flower. Count its stitches by hand first, twice, and write the number down before you open the app.
3. In Sooi, open **Accuracy test** and press **Test a new cloth**. (On a phone, Accuracy test is under **More**.) Take the photo, type your hand count, press **Compare**, then **Save**.
4. Do not remove a cloth because the app did badly on it.
5. The test keeps Sooi's first answer, with nothing corrected. Cotton sewn with two or three strands can come out two or three times too high there. If you use such a cloth, say so next to the result.

The page shows the average miss and keeps every cloth on the list. We said we would pass at 10% or less. If it is worse, say so and show which cloths went wrong.

Then write the result on the tech note. For ten cloths with an average miss of 8.4% and a worst of 15%:

```bash
python3 note/make.py --cloths 10 --miss 8.4 --worst 15
```

Give `--link` in the same command, or the link drops off the note again.

Photograph from straight above, about a hand's width away, in daylight, with the flower filling the frame.

## Film one real minute of sewing (please do this too)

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
