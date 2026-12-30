# Sooi prototype: what was promised, and where it stands

Sooi (सुई) is a meter for handwork. A woman photographs one finished flower, the app marks and counts every stitch, works out her minutes from her own speed, and tells her the least to ask for.

**Where it is:** on GitHub since 30 December 2026, in the private repository pajiala99/sooi. Commits carry no co-author line.
**Dates:** shortlisted 29 Dec 2026, prototype link and one-page tech note 8 Jan 2027 at 11:59 PM, online jury 9 to 12 Jan, video 15 Jan, final 23 Jan.
**Start here:** `HANDOFF.md` for the state and what is left, `HOW_TO_RUN.md` to run and show it.

| # | The deck and form promise | Where it lives | State |
|---|---|---|---|
| 1 | One photo of a flower, every stitch marked and counted | `engine/counter.js`, `engine/count.js`, `app/measure.js` | works; right counts on real cloth so far are one shawl, front and back, one daisy in satin stitch, and four small pieces of other people's work seen on the web. Other embroidery mostly gets no price |
| 2 | One minute of video gives her own speed | `engine/video.js`, `engine/align.js`, `app/speed.js` | works on drawn videos. Fourteen real ones from the web, none filmed the way the app asks, are refused. No real minute filmed our way has been tried |
| 3 | count ÷ speed = minutes, × ₹64.83 an hour × 1.2 = price | `shared/price.js` | works |
| 4 | "Ask for at least ₹13 a flower", read aloud in Hindi or English | `shared/say.js`, `shared/words.js` | works with the phone's voice; Sarvam's voice is ready but was never called, it needs your key |
| 5 | Too tight to count: no price, asks for the back of the cloth | `engine/count.js`, `engine/ridges.js`, `app/measure.js` | works; threads side by side can be counted one petal at a time, with a line drawn around it. The back was tried on one real shawl only. A photo of it is offered to anyone without a cloth. Marks on a pattern printed on the cloth are left out |
| 6 | She can correct any count, kept for training only if she agrees | `app/measure.js`, `app/settings.js` | works |
| 7 | Asks before using a photo, the photo stays on her phone, works with no network | `app/measure.js`, `shared/store.js`, `sw.js` | works, also with the server switched off |
| 8 | Marked photo she can show the trader, who can recount it | `app/papers.js`, `app/work.js` | works |
| 9 | ₹20 tag for craft shops, ₹499 record for each design for exporters | `app/papers.js`, `tag/` | works; prices are ours and untested |
| 10 | Group records, every order's pay for a day against ₹519 | `app/group.js` | works; the sample group is invented and says SAMPLE |
| 11 | Tested on 10 new cloths against a hand count, error on screen | `app/test.js` | the page works; the ten cloths are the team's to do |

## Rules that never change
- Figures from drawn pictures are always called drawn. One photo is never enough to claim accuracy.
- No price when the count can't be trusted.
- No emojis; drawn icons only. Follow Maryada's design system. Hindi and English.
- The deck's first counter stays as it was, in the deck folder on Hardik's Mac.
