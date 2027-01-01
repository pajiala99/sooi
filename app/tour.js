// The three-minute tour: a card above each screen that says what to press and what to look at.
// It only opens the app's own screens with the sample photos, so everything in it is really counted on this
// device.
import { h, icon, btn, $ } from "../shared/ui.js";
import { t, getLang } from "../shared/words.js";
import { SAMPLES, BACK } from "../samples/index.js";
import { go } from "./main.js";
import { guide, stop } from "./aloud.js";
const KEY = "sooi-tour";
const COUNT = /^measure\/(check|sample)/;
// to: the screen it opens. on: the screens it speaks about. A word in {curly brackets} becomes the word on
// that button, so the card always names what is on the screen.
export const STEPS = [
  {
    to: "measure/sample/0",
    on: COUNT,
    a: ["Count the stitches", "टाँके गिनिए"],
    b: [
      "One flower on a real shawl. Each white line is a stitch Sooi found. If a line is wrong, press {modeCut} and tap it. There is one on the gold sequin.",
      "असली शॉल का एक फूल। हर सफ़ेद लकीर एक टाँका है जो सुई ने देखा। लकीर ग़लत हो तो {modeCut} दबाकर उस पर टैप कीजिए। एक ग़लत लकीर सुनहरे सितारे पर है।",
    ],
  },
  {
    to: "speed/sample",
    on: /^(speed|measure\/speed)/,
    a: ["Her own speed", "उसकी अपनी रफ़्तार"],
    b: [
      "One minute of sewing, seen from above. Sooi marks the new stitches in gold and works out how many she sews in a minute. This sample video is drawn, not filmed.",
      "एक मिनट की कढ़ाई, ऊपर से। सुई नए टाँकों पर सुनहरी लकीर बनाती है और बताती है कि एक मिनट में कितने टाँके लगे। यह नमूना वीडियो बनाया हुआ है, असली नहीं।",
    ],
  },
  {
    to: "measure/try/price",
    on: /^measure\/(price|try)/,
    a: ["The least to ask for", "कम से कम कितना माँगना है"],
    b: [
      "Stitches divided by her speed gives the time. That time at the lowest legal wage, plus 20%, gives the price. Press {hear}. Then type 8 as the trader's offer and see what it pays for a day.",
      "टाँके ÷ रफ़्तार = समय। उतने समय की न्यूनतम मज़दूरी और 20% मिलाकर दाम बनता है। {hear} दबाइए। फिर व्यापारी के दाम में 8 लिखिए और देखिए कि दिन के कितने बनते हैं।",
    ],
  },
  {
    to: "measure/try/proof",
    on: /^(paper|work\/|measure\/try)/,
    a: ["Proof for the trader", "व्यापारी के लिए सबूत"],
    b: [
      "She sends him this picture, and he can count the lines himself. The same flower can also become a tag for a shop or a record for an exporter.",
      "यह तस्वीर वह व्यापारी को भेजती है, और वह लकीरें खुद गिन सकता है। इसी फूल से दुकान का टैग और निर्यातक का रिकॉर्ड भी बनता है।",
    ],
  },
  {
    to: "measure/sample/3",
    on: COUNT,
    a: ["When it can't count", "जब सुई नहीं गिन पाती"],
    b: [
      "Here the threads lie too close to tell the stitches apart. So Sooi gives no price and asks for a photo of the back.",
      "यहाँ धागे इतने पास हैं कि टाँके अलग नहीं दिखते। इसलिए सुई दाम नहीं बताती और पीछे की फ़ोटो माँगती है।",
    ],
  },
  {
    to: "measure/sample/back",
    on: COUNT,
    ring: BACK.ring,
    a: ["The back of the cloth", "कपड़े का पिछला हिस्सा"],
    b: [
      "The first shawl, turned over. Here each stitch is one short dash. Draw a line around the diamond, and Sooi counts only what is inside.",
      "वही पहली शॉल, पीछे से। यहाँ हर टाँका एक छोटी लकीर है। हीरे के आकार को उँगली से घेरिए, सुई सिर्फ़ उसके अंदर गिनेगी।",
    ],
  },
  {
    to: "measure/sample/4",
    on: COUNT,
    ring: SAMPLES[4].ring,
    a: ["Threads side by side", "साथ-साथ लगे धागे"],
    b: [
      "Satin stitch by another maker, on cloth Sooi never learned from. Draw a line around the petal that points left, and a second network counts it thread by thread. By eye it has about 37.",
      "किसी और का साटन का काम, जिससे सुई ने कुछ नहीं सीखा। बाईं ओर वाली पंखुड़ी को उँगली से घेरिए। दूसरा नेटवर्क उसे एक-एक धागा करके गिनेगा। आँख से गिनने पर करीब 37 हैं।",
    ],
  },
  {
    to: "group/sample",
    on: /^group/,
    a: ["A women's group", "महिलाओं का समूह"],
    b: [
      "Each order the group has taken, and what it really pays for a day of work. These orders are invented. Three of the six pay less than the lowest legal wage.",
      "समूह का हर ऑर्डर, और उससे दिन के सचमुच कितने बनते हैं। ये ऑर्डर मन से बनाए हुए हैं। छह में से तीन में न्यूनतम मज़दूरी से कम मिलता है।",
    ],
  },
  {
    to: "measure",
    on: /^measure/,
    a: ["Now your own cloth", "अब अपना कपड़ा"],
    b: [
      "Photograph any hand embroidery from straight above, in daylight, so close that one flower fills the photo. Or press {liveBtn}, and Sooi counts while you aim. If it can't tell the stitches apart, it says so.",
      "हाथ की किसी भी कढ़ाई की फ़ोटो ठीक ऊपर से लीजिए, दिन की रोशनी में, इतने पास से कि एक फूल से पूरी फ़ोटो भर जाए। या {liveBtn} दबाइए, सुई साथ-साथ गिनेगी। टाँके अलग न दिखें तो वह साफ़ कह देगी।",
    ],
  },
];
const now = () => {
  const v = sessionStorage.getItem(KEY);
  return v == null ? -1 : Math.min(STEPS.length - 1, Math.max(0, +v || 0));
};
const here = () => location.hash.replace(/^#\/?/, "").split("?")[0];
const at = (i) => {
  sessionStorage.setItem(KEY, i);
  go(STEPS[i].to);
};
const leave = () => {
  sessionStorage.removeItem(KEY);
  guide(null);
  $(".tour")?.remove();
};

// #/tour starts it, #/tour/3 starts at the third step
export default function (view, [n]) {
  const i = Math.min(STEPS.length, Math.max(1, +n || 1)) - 1;
  sessionStorage.setItem(KEY, i);
  location.replace("#/" + STEPS[i].to);
}
export function card() {
  // she went on by herself, with the app's own buttons
  let i = now();
  if (i < 0 || here().startsWith("tour")) return "";
  if (!STEPS[i].on.test(here()) && STEPS[i + 1]?.on.test(here())) sessionStorage.setItem(KEY, ++i);
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  const w = (k) => k[getLang() === "hi" ? 1 : 0].replace(/\{(\w+)\}/g, (_, q) => t(q));
  const step = h("p", { class: "at" }, t("tourAt", { i: i + 1, n: STEPS.length }));
  const end = btn(t("tourEnd"), leave, { kind: last ? "" : "link" });
  // somewhere else in the app
  if (!s.on.test(here()))
    return h(
      "section",
      { class: "guide tour away noprint", "aria-label": t("tour") },
      step,
      h(
        "div",
        { class: "paths" },
        btn(t("tourBack"), () => at(i)),
        end,
      ),
    );
  guide(() => stop(w(s.a)) + " " + w(s.b));
  return h(
    "section",
    { class: "guide tour noprint", "aria-label": t("tour") },
    h("div", {}, step, h("h2", {}, w(s.a)), h("p", {}, w(s.b))),
    h(
      "div",
      { class: "paths" },
      s.ring &&
        btn(t("tourDraw"), () => dispatchEvent(new CustomEvent("sooi-draw", { detail: s.ring })), {
          ic: "hand",
        }),
      i > 0 && btn(t("back"), () => at(i - 1)),
      !last &&
        h("button", { type: "button", class: "btn", onclick: () => at(i + 1) }, t("tourNext"), icon("right")),
      end,
    ),
  );
}
