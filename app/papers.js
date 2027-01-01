// The three papers made from one measured flower: the proof picture for the trader, the tag for a craft shop,
// the record for an exporter.
import { h, btn, save, toast, sampleTag, LOGO } from "../shared/ui.js";
import { t, day, getLang, address } from "../shared/words.js";
import { get, settings } from "../shared/store.js";
import { rs, one, clock, pieces, paysADay } from "../shared/price.js";
import { pack, tagText, drawMap, unpack, MOST } from "../shared/map.js";
import { openPhoto, strokes, toBlob, veil } from "./photo.js";
import { wage, time, credit } from "./common.js";
import { tell, stop } from "./aloud.js";

export default async function (view, [kind, id]) {
  const f = await get("flowers", id);
  const p = f && (await get("photos", id));
  if (!f || !p) {
    view.append(
      h("div", { class: "state" }, h("b", {}, t("gone")), btn(t("work"), null, { href: "#/work" })),
    );
    return;
  }
  const make = { proof, tag, record }[kind] || proof;
  const title = { tag: "tagTitle", record: "recTitle" }[kind] || "proofTitle";
  view.append(
    h(
      "nav",
      { class: "bc noprint" },
      h("a", { href: "#/work" }, t("work")),
      " / ",
      h("a", { href: "#/work/" + id }, f.name),
      " / ",
      t(title),
    ),
  );
  return make(view, f, await openPhoto(p.blob, 1600), p.region);
}
// Draws the measured flower into a frame, never past the photo's edge, with everything that was not counted a
// little darker.
function picture(x, f, photo, region, L, T, W, H, thick) {
  const b = f.box || { x: 0, y: 0, w: photo.width, h: photo.height };
  const fill = Math.max(W / photo.width, H / photo.height);
  const k = Math.min(Math.max(fill, Math.min(W / (b.w * 1.14), H / (b.h * 1.14))), Math.max(fill, 6));
  const hold = (at, size, room) =>
    size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, at));
  const ok = b.w * k <= W && b.h * k <= H;
  const z = ok ? k : Math.min(W / (b.w * 1.06), H / (b.h * 1.06));
  const ox = hold(W / 2 - (b.x + b.w / 2) * z, photo.width * z, W);
  const oy = hold(H / 2 - (b.y + b.h / 2) * z, photo.height * z, H);
  x.save();
  x.beginPath();
  x.roundRect(L, T, W, H, 20);
  x.clip();
  x.fillStyle = "#EFEAE3";
  x.fillRect(L, T, W, H);
  x.translate(L + ox, T + oy);
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = "high";
  x.drawImage(photo, 0, 0, photo.width * z, photo.height * z);
  x.beginPath();
  x.rect(0, 0, photo.width * z, photo.height * z);
  x.clip();
  if (region) {
    x.imageSmoothingQuality = "high";
    x.drawImage(veil(region, 118), 0, 0, region.W * region.cell * z, region.H * region.cell * z);
  }
  strokes(x, f.marks, z, { thick });
  x.restore();
}
const logo = () =>
  new Promise((yes) => {
    const i = new Image();
    i.onload = () => yes(i);
    i.onerror = () => yes(null);
    i.src =
      "data:image/svg+xml," +
      encodeURIComponent(
        LOGO.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" '),
      );
  });
const serif = '"Newsreader","Noto Serif Devanagari","Kohinoor Devanagari",Georgia,serif';
const sans = '"Inter","Noto Sans Devanagari","Kohinoor Devanagari","Nirmala UI",system-ui,sans-serif';
const fonts = () =>
  Promise.all(
    [`600 60px ${serif}`, `500 30px ${sans}`, `400 30px ${sans}`].map((f) => document.fonts.load(f, "A9₹")),
  );

// ---- proof picture ----
async function drawProof(f, photo, region) {
  await fonts();
  const W = 1080;
  const H = 1500;
  const c = h("canvas");
  const x = c.getContext("2d");
  c.width = W;
  c.height = H;
  const L = 60;
  const IW = W - 2 * L;
  const IH = 780;
  const IY = 130;
  const line = (s, y, font, ink, at = L, end = false) => {
    x.font = font;
    x.fillStyle = ink;
    x.textAlign = end ? "right" : "left";
    x.fillText(s, at, y);
    return x.measureText(s).width;
  };
  const wrap = (s, y, font, ink, wide, lead) => {
    x.font = font;
    let row = "";
    for (const w of s.split(" ")) {
      if (row && x.measureText(row + " " + w).width > wide) {
        line(row, y, font, ink);
        y += lead;
        row = w;
      } else row = row ? row + " " + w : w;
    }
    line(row, y, font, ink);
    return y + lead;
  };
  x.fillStyle = "#fff";
  x.fillRect(0, 0, W, H);
  const g = await logo();
  if (g) x.drawImage(g, L, 34, 66, 66);
  const lw = line("Sooi", 84, `600 46px ${serif}`, "#1B1A17", L + 84);
  line("सुई", 84, `500 32px ${sans}`, "#5B5750", L + 98 + lw);
  line([address(), day(f.at)].filter(Boolean).join(" · "), 82, `400 28px ${sans}`, "#5B5750", W - L, true);
  picture(x, f, photo, region, L, IY, IW, IH, 1.25);
  let y = IY + IH + 84;
  line(t("pcHead", { n: f.count }), y, `600 56px ${serif}`, "#1B1A17");
  y = wrap(t("pcLine"), y + 54, `400 31px ${sans}`, "#5B5750", IW, 42);
  line(t("pcSpeed", { r: one(f.speed.perMin), m: time(f.minutes) }), y + 22, `500 33px ${sans}`, "#1B1A17");
  x.fillStyle = "#4B1526";
  x.beginPath();
  x.roundRect(L, 1200, IW, 200, 20);
  x.fill();
  line(t("pcAsk", { ask: rs(f.ask) }), 1292, `600 50px ${serif}`, "#fff", L + 36);
  line(t("pcWage", { day: rs(Math.round(f.wageDay)) }), 1350, `400 28px ${sans}`, "#EBD3DA", L + 36);
  line(
    [f.sample ? t("sample") : null, credit(f.credit)].filter(Boolean).join(" · ") ||
      t(f.by === "hand" ? "countedBy" : "counted"),
    1456,
    `400 24px ${sans}`,
    "#736E66",
  );
  return c;
}
async function proof(view, f, photo, region) {
  view.classList.add("narrow");
  const c = await drawProof(f, photo, region);
  const blob = await toBlob(c, 0.92);
  const file = new File([blob], `sooi-${f.count}.jpg`, { type: "image/jpeg" });
  const can = navigator.canShare?.({ files: [file] });
  const src = URL.createObjectURL(blob);
  tell(() => t("sayProof") + " " + t(can ? "saySend" : "saySave"));
  view.append(
    h(
      "div",
      { class: "pagehead" },
      h("div", {}, h("h1", {}, t("proofTitle"))),
      h(
        "div",
        { class: "acts" },
        can &&
          btn(
            t("share"),
            async () => {
              try {
                await navigator.share({ files: [file], title: "Sooi" });
              } catch (e) {
                if (e.name !== "AbortError") toast(t("download"));
              }
            },
            { kind: "primary", ic: "share" },
          ),
        btn(t("download"), () => save(blob, file.name), { kind: can ? "" : "primary", ic: "save" }),
      ),
    ),
    h("img", {
      class: "paper proofpic",
      src,
      alt: stop(t("pcHead", { n: f.count })) + " " + t("pcAsk", { ask: rs(f.ask) }),
    }),
    h(
      "p",
      { class: "row", style: "justify-content:center" },
      btn(t("recount"), null, { href: "#/work/" + f.id, ic: "hand" }),
    ),
  );
  return () => URL.revokeObjectURL(src);
}

// ---- craft-shop tag ----
const qr = () =>
  globalThis.qrcode
    ? Promise.resolve()
    : new Promise((yes, no) => {
        const s = h("script", {
          src: new URL("../vendor/qrcode.js", import.meta.url).href,
          onload: yes,
          onerror: no,
        });
        document.head.append(s);
      });
export function qrSvg(text) {
  const q = globalThis.qrcode(0, "L");
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  const m = 4;
  let d = "";
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (q.isDark(r, c)) {
        let e = c;
        while (e + 1 < n && q.isDark(r, e + 1)) e++;
        d += `M${c + m} ${r + m}h${e - c + 1}v1h-${e - c + 1}z`;
        c = e;
      }
  return `<svg viewBox="0 0 ${n + 2 * m} ${n + 2 * m}" shape-rendering="crispEdges" role="img" aria-label="QR"><path fill="#fff" d="M0 0h${n + 2 * m}v${n + 2 * m}H0z"/><path d="${d}"/></svg>`;
}
async function tag(view, f) {
  await qr();
  const s = settings();
  const n = f.many || 1;
  const total = f.count * n;
  const mins = f.minutes * n;
  const map = pack(f.marks);
  let named = !!s.name;
  let copies = 1;
  const link = () =>
    new URL(
      "tag/#" +
        tagText({
          c: f.count,
          r: Math.round(f.speed.perMin * 10) / 10,
          n: n > 1 ? n : null,
          d: new Date(f.at).toLocaleDateString("sv-SE"),
          w: named ? s.name : null,
          p: named ? s.place : null,
          m: map,
          s: f.sample ? 1 : null,
        }),
      location.href.split("#")[0].split("?")[0],
    ).href;
  const one1 = () => {
    const c = h("canvas");
    c.width = c.height = 360;
    drawMap(c.getContext("2d"), unpack(map), 0, 0, 360, { width: 5 });
    return h(
      "article",
      { class: "tagcard" },
      h("i", { class: "hole" }),
      h("div", { class: "brand", html: LOGO + '<b>Sooi</b><span lang="hi">सुई</span>' }),
      h("div", { class: "hrs" }, t("tagHand", { h: time(mins) })),
      h("p", {}, t("tagCount", { n: total.toLocaleString("en-IN") })),
      h("div", { class: "pair" }, c, h("div", { html: qrSvg(link()) })),
      h("p", { class: "scan" }, t("tagScan")),
      named &&
        s.name &&
        h("p", { class: "by" }, t("tagBy", { name: s.name + (s.place ? ", " + s.place : "") })),
      f.sample && sampleTag(),
    );
  };
  const sheet = h("div", { class: "tags" });
  const paint = () => {
    sheet.replaceChildren(...Array.from({ length: copies }, one1));
    see.href = link();
  };
  const see = h("a", { class: "btn", target: "_blank", rel: "noopener" }, t("tagOpen"));
  view.append(
    h(
      "div",
      { class: "pagehead noprint" },
      h("div", {}, h("h1", {}, t("tagTitle")), h("p", {}, t("tagSub"))),
      h(
        "div",
        { class: "acts" },
        btn(t("print"), () => print(), { kind: "primary", ic: "print" }),
        see,
      ),
    ),
    h(
      "div",
      { class: "filterbar noprint" },
      s.name &&
        h(
          "label",
          { class: "check" },
          h("input", {
            type: "checkbox",
            checked: named,
            onchange: (e) => {
              named = e.target.checked;
              paint();
            },
          }),
          t("tagName"),
        ),
      h(
        "label",
        { class: "row", style: "gap:8px" },
        t("tagCopies"),
        h("input", {
          class: "inp",
          type: "number",
          min: 1,
          max: 40,
          value: "1",
          style: "width:76px",
          oninput: (e) => {
            copies = Math.max(1, Math.min(40, Math.round(+e.target.value) || 1));
            paint();
          },
        }),
      ),
    ),
    sheet,
  );
  paint();
}

// ---- exporter's record ----
async function record(view, f, photo, region) {
  const s = settings();
  const n = f.many || 1;
  const w = wage();
  const whole = pieces(n, f.count, f.speed.perMin, {
    ...w,
    day: f.wageDay,
    hour: f.wageDay === w.day ? w.hour : f.wageDay / 8,
  });
  const paid = f.agreed ?? null;
  const no = "S-" + f.id.slice(0, 8).toUpperCase();
  const c = h("canvas");
  const side = 760;
  c.width = c.height = side;
  picture(c.getContext("2d"), f, photo, region, 0, 0, side, side, 1.1);
  const m = h("canvas");
  m.width = m.height = side;
  drawMap(m.getContext("2d"), unpack(pack(f.marks)), 0, 0, side, { width: 8 });
  const row = (a, v, tot) => [
    h("dt", { class: tot ? "tot" : "" }, a),
    h("dd", { class: tot ? "tot" : "" }, v),
  ];
  view.append(
    h(
      "div",
      { class: "pagehead noprint" },
      h("div", {}, h("h1", {}, t("recTitle")), h("p", {}, t("record2", { p: rs(499) }))),
      h(
        "div",
        { class: "acts" },
        btn(t("print"), () => print(), { kind: "primary", ic: "print" }),
      ),
    ),
    h(
      "article",
      { class: "paper a4" },
      h(
        "header",
        {},
        h("div", { class: "brand", html: LOGO + '<b>Sooi</b><span lang="hi">सुई</span>' }),
        h(
          "div",
          {},
          h("b", {}, t("recTitle")),
          h("small", {}, [no, day(f.at), address()].filter(Boolean).join(" · ")),
          f.sample && sampleTag(),
        ),
      ),
      h("h2", {}, f.name),
      h(
        "div",
        { class: "two" },
        h("figure", {}, c, h("figcaption", {}, t("recPhoto"), f.credit ? " " + credit(f.credit) + "." : "")),
        h("figure", {}, m, h("figcaption", {}, stop(t("recMap")) + " " + t("recRecount"))),
      ),
      h(
        "div",
        { class: "two" },
        h(
          "dl",
          { class: "kv" },
          s.name && row(t("recMaker"), s.name + (s.place ? ", " + s.place : "")),
          row(t("recCount"), String(f.count)),
          row(t("recSpeed"), t("perMin", { n: one(f.speed.perMin) })),
          row(t("recTime"), time(f.minutes)),
          n > 1 && [
            row(t("recPiece"), n.toLocaleString("en-IN")),
            row(t("recPieceTime"), time(whole.minutes)),
          ],
        ),
        h(
          "dl",
          { class: "kv" },
          row(t("recWage"), rs(f.wageDay, 2)),
          row(t("recLeast"), rs(f.ask)),
          n > 1 &&
            row(t("recLeastPiece", { n: n.toLocaleString("en-IN"), one: rs(whole.one, 2) }), rs(whole.ask)),
          paid != null && row(t("recPaid"), rs(paid)),
          paid != null && row(t("recDay"), rs(paysADay(paid, f.minutes)), true),
        ),
      ),
      h("div", { class: "two signs" }, h("div", {}, t("recSign")), h("div", {}, t("recSign2"))),
      h("p", { class: "fine" }, t("recLimit")),
    ),
  );
}
