// What a shopper sees after scanning the tag. Everything here came out of the code itself: no photo, no
// server, no account.
import { h, $, btn, LOGO, sampleTag } from "../shared/ui.js";
import { day } from "../shared/words.js";
import { readTag, drawMap } from "../shared/map.js";
import { clock, one } from "../shared/price.js";
const W = {
  hand: ["{h} of handwork", "हाथ का काम, {h}"],
  one: ["{n} stitches, sewn by hand", "हाथ से लगाए {n} टाँके"],
  many: ["{f} flowers, {n} stitches, sewn by hand", "{f} फूल, {n} टाँके, सब हाथ से"],
  by: ["Made by {w}", "{w} का काम"],
  on: ["Measured {d}", "{d} को नापा"],
  map: ["One flower, stitch by stitch", "एक फूल, टाँका-टाँका"],
  map2: [
    "Each line is one of the {c} stitches in the flower that was measured.",
    "हर लकीर नापे गए फूल का एक टाँका है। कुल {c} टाँके।",
  ],
  count: ["Count along", "साथ में गिनिए"],
  again: ["Start over", "फिर से"],
  tap: ["Tap the picture to count. {i} of {c}", "गिनने के लिए तस्वीर पर टैप कीजिए। {c} में से {i}"],
  done: ["All {c} counted.", "सब {c} गिन लिए।"],
  check: ["Check it on the cloth", "कपड़े पर जाँचिए"],
  c1: ["Find one flower like this on the piece.", "कपड़े पर ऐसा एक फूल ढूँढिए।"],
  c2: [
    "Count its stitches. The number should be close to {c}.",
    "उसके टाँके गिनिए। गिनती {c} के पास होनी चाहिए।",
  ],
  c3: [
    "At her own speed of {r} stitches a minute, one flower took {t}.",
    "उसकी अपनी रफ़्तार एक मिनट में {r} टाँके है। एक फूल में {t} लगे।",
  ],
  bad: ["This tag could not be read", "यह टैग पढ़ा नहीं गया"],
  bad2: ["Scan the code again, close and flat.", "कोड को पास से और सीधा रखकर फिर स्कैन कीजिए।"],
  sum: [
    "Counted from a photo of the piece. The maker checked the count.",
    "कपड़े की फ़ोटो से गिना गया। गिनती बनाने वाली ने जाँची।",
  ],
  you: ["Do you embroider too?", "आप भी कढ़ाई करती हैं?"],
  you2: [
    "Sooi counts the stitches in your own photo and tells you the least to ask for. It is free.",
    "सुई ऐप आपकी फ़ोटो में टाँके गिनता है और बताता है कि कम से कम कितना माँगना है। यह मुफ़्त है।",
  ],
  open: ["Open Sooi", "ऐप खोलिए"],
};
let hi = (navigator.language || "").startsWith("hi");
let upto = -1;
const say = (k, v = {}) => W[k][hi ? 1 : 0].replace(/\{(\w+)\}/g, (_, q) => v[q] ?? "");
function show() {
  const g = readTag(location.hash);
  const lang = hi ? "hi" : "en";
  document.documentElement.lang = lang;
  const top = h(
    "header",
    { class: "tagtop" },
    h("div", { class: "brand", html: LOGO + '<b>Sooi</b><span lang="hi">सुई</span>' }),
    h(
      "div",
      { class: "seg sm" },
      [
        ["en", "English"],
        ["hi", "हिन्दी"],
      ].map(([k, n]) =>
        h(
          "button",
          {
            type: "button",
            lang: k,
            "aria-pressed": String(lang === k),
            onclick: () => {
              hi = k === "hi";
              show();
            },
          },
          n,
        ),
      ),
    ),
  );
  const view = h("main", { class: "container narrow tagpage" });
  $("#app").replaceChildren(top, view);
  if (!g) {
    view.append(h("div", { class: "state" }, h("b", {}, say("bad")), h("p", {}, say("bad2"))));
    return;
  }
  const mins = g.c / g.r;
  const who = [g.w, g.p].filter(Boolean).join(", ");
  document.title = say("hand", { h: clock(mins * g.n, lang) }) + " · Sooi";
  view.append(
    h("h1", {}, say("hand", { h: clock(mins * g.n, lang) })),
    h(
      "p",
      { class: "lead" },
      g.n > 1
        ? say("many", { f: g.n.toLocaleString("en-IN"), n: (g.c * g.n).toLocaleString("en-IN") })
        : say("one", { n: g.c.toLocaleString("en-IN") }),
    ),
    h(
      "p",
      { class: "muted" },
      [
        who && say("by", { w: who }),
        g.d && !Number.isNaN(Date.parse(g.d)) && say("on", { d: day(g.d, lang) }),
      ]
        .filter(Boolean)
        .join(" · "),
      " ",
      g.s && sampleTag(),
    ),
  );
  if (g.m?.length) {
    const c = h("canvas", { role: "img", "aria-label": say("map2", { c: g.c }) });
    const S = 720;
    const note = h("p", { class: "muted", "aria-live": "polite" });
    const b = btn(
      say("count"),
      () => {
        upto = upto < 0 ? 0 : -1;
        paint();
      },
      { ic: "hand" },
    );
    const x = c.getContext("2d");
    c.width = c.height = S;
    const mx = g.m.reduce((s, m) => s + m.x, 0) / g.m.length;
    const my = g.m.reduce((s, m) => s + m.y, 0) / g.m.length;
    const ms = [...g.m].sort((p, q) => Math.atan2(p.y - my, p.x - mx) - Math.atan2(q.y - my, q.x - mx));
    const paint = () => {
      x.clearRect(0, 0, S, S);
      drawMap(x, ms, 0, 0, S, { upto, width: 8 });
      note.textContent =
        upto < 0
          ? say("map2", { c: g.c })
          : upto >= ms.length
            ? say("done", { c: ms.length })
            : say("tap", { i: upto, c: ms.length });
      b.lastChild.textContent = say(upto < 0 ? "count" : "again");
    };
    const hit = () => {
      if (upto < 0 || upto >= ms.length) return;
      upto++;
      navigator.vibrate?.(8);
      paint();
    };
    c.addEventListener("pointerdown", hit);
    view.append(
      h(
        "section",
        { class: "card" },
        h("div", { class: "card-h" }, h("h2", {}, say("map"))),
        h(
          "div",
          { class: "card-b mapbox" },
          c,
          note,
          h("div", { class: "row", style: "justify-content:center" }, b),
        ),
      ),
    );
    paint();
    if (upto < 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches && !document.hidden) {
      const t0 = performance.now();
      const step = (now) => {
        if (upto >= 0 || !c.isConnected) return;
        const u = Math.min(1, (now - t0) / 1100);
        x.clearRect(0, 0, S, S);
        drawMap(x, ms.slice(0, Math.max(1, Math.round(ms.length * u))), 0, 0, S, { width: 8 });
        if (u < 1) requestAnimationFrame(step);
        else paint();
      };
      requestAnimationFrame(step);
    }
  }
  view.append(
    h(
      "section",
      { class: "card about" },
      h("div", { class: "card-h" }, h("h2", {}, say("check"))),
      h(
        "div",
        { class: "card-b" },
        h(
          "ol",
          {},
          h("li", {}, say("c1")),
          h("li", {}, say("c2", { c: g.c })),
          h("li", {}, say("c3", { r: one(g.r), t: clock(mins, lang) })),
        ),
        h("p", { class: "small faint", style: "margin-top:12px" }, say("sum")),
      ),
    ),
    h(
      "section",
      { class: "guide" },
      h("div", {}, h("h2", {}, say("you")), h("p", {}, say("you2"))),
      h("div", { class: "paths" }, btn(say("open"), null, { href: "../", ic: "camera" })),
    ),
  );
}
addEventListener("hashchange", show);
show();
