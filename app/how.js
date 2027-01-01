// What Sooi does, in plain words, and what it can't do. Honest limits first, sources last.
import { h, icon, btn } from "../shared/ui.js";
import { t, getLang } from "../shared/words.js";
import { SAMPLES, BACK } from "../samples/index.js";
import { tell, lines } from "./aloud.js";
import { passOn } from "./common.js";
const T = {
  sub: ["From one photo to the least to ask for.", "एक फ़ोटो से उस दाम तक, जो कम से कम माँगना है।"],
  steps: [
    [
      "camera",
      ["Photo", "फ़ोटो"],
      ["Photograph one finished flower in daylight.", "दिन की रोशनी में एक पूरे बने फूल की फ़ोटो लीजिए।"],
    ],
    [
      "target",
      ["Count", "गिनती"],
      [
        "The phone draws a line on every stitch it sees and counts the lines. Then it counts again in a different way. If the two counts are far apart, it asks you to check.",
        "फ़ोन हर दिखने वाले टाँके पर लकीर बनाता है और गिनता है। फिर दूसरे तरीके से दोबारा गिनता है। दोनों गिनतियाँ अलग हों तो आपसे जाँचने को कहता है।",
      ],
    ],
    [
      "clock",
      ["Speed", "रफ़्तार"],
      [
        "One minute of sewing shows how many stitches you finish in a minute. Nobody else's speed is used.",
        "एक मिनट की कढ़ाई से पता चलता है कि आप एक मिनट में कितने टाँके लगाती हैं। किसी और की रफ़्तार नहीं ली जाती।",
      ],
    ],
    [
      "list",
      ["Price", "दाम"],
      [
        "Stitches divided by your speed gives minutes. Those minutes at the lowest legal wage, plus 20%, give the least to ask for.",
        "टाँके ÷ आपकी रफ़्तार = मिनट। उतने मिनट की न्यूनतम मज़दूरी और 20% मिलाकर कम से कम दाम बनता है।",
      ],
    ],
    [
      "image",
      ["Proof", "सबूत"],
      [
        "Show the marked photo to the trader. They can count the lines themselves.",
        "निशान वाली फ़ोटो व्यापारी को दिखाइए। वह लकीरें खुद गिन सकता है।",
      ],
    ],
    [
      "sound",
      ["Read aloud", "सुनिए"],
      [
        "Tap the speaker at the top. From then on Sooi reads every step aloud, so nobody has to be able to read. Tap it while it speaks to make it quiet.",
        "ऊपर स्पीकर पर टैप कीजिए। फिर सुई हर कदम बोलकर बताती है, इसलिए पढ़ना आना ज़रूरी नहीं। बोलते समय टैप करने से चुप हो जाती है।",
      ],
    ],
  ],
  h1: ["When it gives no price", "सुई कब दाम नहीं बताती"],
  p1: [
    "Some stitches lie so close that a photo can't show them one by one. Then Sooi says so and gives no price. If the threads lie side by side, as in satin stitch, draw a line around one petal and Sooi tries to count it thread by thread. Otherwise it asks for a photo of the back of the cloth. If the back is also too tight, you can count by hand: tap once on every stitch and Sooi keeps the number.",
    "कुछ टाँके इतने पास होते हैं कि फ़ोटो में अलग नहीं दिखते। तब सुई साफ़ कह देती है और दाम नहीं बताती। अगर धागे साथ-साथ लगे हों, जैसे साटन के काम में, तो एक पंखुड़ी को उँगली से घेर दीजिए। सुई उसे एक-एक धागा करके गिनने की कोशिश करेगी। नहीं तो वह कपड़े के पीछे की फ़ोटो माँगती है। पीछे से भी न दिखें तो खुद गिनिए: हर टाँके पर एक टैप, गिनती सुई रखेगी।",
  ],
  h2: ["What to know before you trust it", "भरोसा करने से पहले"],
  l2: [
    [
      "Check the count every time. Sooi learned from pictures drawn by a computer, and it has been tried on only a few real cloths so far.",
      "गिनती हर बार जाँचिए। सुई ने कंप्यूटर से बनी तस्वीरों से सीखा है, और असली कपड़ों पर अभी कम जाँची गई है।",
    ],
    [
      "It is made for straight stitches you can see one by one, as in phulkari. It does not count chain stitch, knots or beads.",
      "यह सीधे, अलग-अलग दिखने वाले टाँकों के लिए है, जैसे फुलकारी में। चेन स्टिच, गाँठ या मोती नहीं गिनती।",
    ],
    [
      "The price is the least the law allows for your time. It is not the most your skill is worth.",
      "यह दाम आपके समय की कानूनी न्यूनतम मज़दूरी है। आपके हुनर की क़ीमत इससे ज़्यादा हो सकती है।",
    ],
    [
      "Thread, cloth and travel are not in the price. Add them.",
      "धागा, कपड़ा और आने-जाने का ख़र्च इसमें नहीं है। वह अलग जोड़िए।",
    ],
  ],
  h3: ["Your photos", "आपकी फ़ोटो"],
  p3: [
    "Counting happens on this phone, so photos are never sent anywhere. What the live camera sees is counted and forgotten, until you take the photo. You can delete one flower, or everything, at any time.",
    "गिनती इसी फ़ोन में होती है, इसलिए फ़ोटो कहीं नहीं भेजी जाती। लाइव कैमरा जो देखता है वह गिनकर भूल जाता है, जब तक आप फ़ोटो न लें। आप एक फूल या सब कुछ कभी भी मिटा सकती हैं।",
  ],
  h4: ["Where the figures come from", "आँकड़े कहाँ से आए"],
  l4: [
    [
      "Lowest legal wage: Punjab, unskilled work, ₹518.69 a day from 1 May 2026. You can change it in Settings.",
      "न्यूनतम मज़दूरी: पंजाब, अकुशल काम, 1 मई 2026 से ₹518.69 रोज़। सेटिंग में बदल सकती हैं।",
    ],
    [
      "The extra 20%: Ethical Trading Initiative, guide to fair piece rates for homeworkers. British minimum wage law uses the same sum.",
      "20% ज़्यादा: एथिकल ट्रेडिंग इनिशिएटिव की गाइड, घर से काम करने वालों के सही दाम पर। ब्रिटेन का न्यूनतम मज़दूरी कानून भी यही हिसाब लगाता है।",
    ],
  ],
  credit: ["Sample photos, cropped. ", "नमूना फ़ोटो, काटी हुई। "],
};
export default async function (view) {
  const w = (k) => k[getLang() === "hi" ? 1 : 0];
  view.classList.add("narrow", "about");
  tell(() => lines(view.querySelectorAll("h1,h2,h3,p,li:not(.credit)")));
  view.append(
    h(
      "div",
      { class: "pagehead" },
      h("div", {}, h("h1", {}, t("how")), h("p", {}, w(T.sub))),
      h(
        "div",
        { class: "acts" },
        btn(t("tour"), null, { ic: "flag", href: "#/tour" }),
        btn(t("trySample"), null, { kind: "primary", ic: "image", href: "#/measure/sample" }),
      ),
    ),
    h(
      "section",
      { class: "card ways" },
      T.steps.map(([ic, a, b]) =>
        h(
          "div",
          { class: "way" },
          icon(ic, "l"),
          h("div", {}, h("h3", {}, w(a)), h("p", { style: "margin:2px 0 0" }, w(b))),
        ),
      ),
    ),
    h("h2", {}, w(T.h1)),
    h("p", {}, w(T.p1)),
    h("h2", {}, w(T.h2)),
    h(
      "ul",
      {},
      T.l2.map((l) => h("li", {}, w(l))),
    ),
    h("p", { style: "margin-top:12px" }, btn(t("testTitle"), null, { href: "#/test", ic: "target" })),
    h("h2", {}, w(T.h3)),
    h("p", {}, w(T.p3)),
    h("h2", {}, w(T.h4)),
    h(
      "ul",
      {},
      T.l4.map((l) => h("li", {}, w(l))),
      h(
        "li",
        { class: "credit" },
        w(T.credit),
        [...new Set([...SAMPLES, BACK].map((s) => s.page))].flatMap((page, i) => {
          const own = [...SAMPLES, BACK].filter((s) => s.page === page);
          return [
            i ? "; " : null,
            own.map((s) => s.name[getLang()]).join(", ") + ": ",
            h("a", { href: page, target: "_blank", rel: "noopener" }, own[0].by),
          ];
        }),
      ),
    ),
    passOn(),
  );
}
