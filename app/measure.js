// One flower, from photo to price: photo, check, speed, price. What she has done so far is kept in `f` while
// she moves between the steps.
import { h, add, icon, btn, dialog, toast, field, sampleTag } from "../shared/ui.js";
import { t, getLang } from "../shared/words.js";
import { settings, put, all, id } from "../shared/store.js";
import { price, pieces, paysADay, fair, rs, one } from "../shared/price.js";
import { say, hush } from "../shared/say.js";
import { count, around, warm } from "../engine/counter.js";
import {
  flowers,
  middleFlower,
  apart,
  regionOf,
  regionFrom,
  boxOf,
  within,
  join,
  bundle,
  lined,
  RULES,
} from "../engine/count.js";
import { openPhoto, whyShut, toBlob, thumb, shrinkTo } from "./photo.js";
import { board, nearest, like } from "./board.js";
import { SAMPLES, BACK, CREDITS } from "../samples/index.js";
import { go } from "./main.js";
import { wage, time } from "./common.js";
import { tell, talk, read, quiet, stop, on as aloud } from "./aloud.js";
import { speedPicker } from "./speed.js";

let f = null;
const fresh = (side = "front", demo = false) => ({
  side,
  demo,
  photo: null,
  credit: null,
  whole: null,
  groups: [],
  region: null,
  marks: [],
  got: null,
  by: "sooi",
  undo: [],
  parts: 1,
  per: 1,
  lines: [],
  adding: false,
  speed: null,
  offer: null,
  many: null,
  name: "",
});
// stitches she put right, not the parts she added. Saying how many lines a stitch has starts from the marks
// as they were found
const fixes = () => {
  let n = 0;
  for (const u of f.undo) n = !u.was ? n + 1 : "per" in u.was ? 0 : n;
  return n;
};
const usable = () =>
  f?.photo &&
  (f.by === "hand"
    ? f.marks.length >= RULES.minMarks
    : f.got && ["ok", "check"].includes(f.got.flag) && f.marks.length > 0);

export default async function (view, [step = "", which = ""]) {
  if (step === "sample") {
    const s = which === "back" ? BACK : SAMPLES[+which || 0] || SAMPLES[0];
    f = { ...fresh(s === BACK ? "back" : "front"), speed: (s === BACK && f?.speed) || null };
    f.photo = await openPhoto(s.src);
    f.credit = s;
    step = "check";
    history.replaceState(null, "", "#/measure/check");
  }
  if (step === "try") {
    waiting();
    if (which === "proof") {
      const had = (await all("flowers")).find((q) => q.sample && q.side === "front" && !q.rows);
      if (!had) await example();
      return location.replace("#/paper/proof/" + (had?.id || (await keepFlower())));
    }
    await example();
    step = "price";
    history.replaceState(null, "", "#/measure/price");
  }
  if (step === "live") {
    // browsers give the camera only to pages that came over https, or from this computer itself
    if (settings().consent && navigator.mediaDevices?.getUserMedia) f ||= fresh();
    else step = "";
  } else if (step && !f?.photo) step = "";
  if ((step === "speed" || step === "price") && !usable()) step = "check";
  if (step === "price" && !f.speed) step = "speed";
  const show = { live: liveStep, check: checkStep, speed: speedStep, price: priceStep }[step] || photoStep;
  view.append(
    h("nav", { class: "bc" }, h("a", { href: "#/" }, t("home")), " / ", t("measureFlower")),
    stepper(Math.max(0, ["", "check", "speed", "price"].indexOf(step))),
  );
  return show(view);
}
const waiting = () =>
  document
    .querySelector("#main")
    ?.replaceChildren(
      h(
        "div",
        { class: "container" },
        h("div", { class: "state", role: "status" }, h("b", {}, t("counting"))),
      ),
    );
// the first sample photo, counted now, at the sample speed: for a visitor who wants to see the price or the
// trader's picture at once. A count they have just corrected is kept
async function example() {
  if (f?.credit !== SAMPLES[0] || !usable()) {
    f = { ...fresh(), photo: await openPhoto(SAMPLES[0].src), credit: SAMPLES[0] };
    f.whole = await count(f.photo, { maps: true });
    f.groups = flowers(f.whole.all, f.whole.thread);
    const w = f.photo.width;
    const hh = f.photo.height;
    const region = regionOf(f.whole.all, middleFlower(f.groups, w, hh).idx, w, hh);
    const got = await count(f.photo, {
      area: around(boxOf(region), f.photo),
      region,
      from: (f.whole.scale * RULES.want) / f.whole.width,
    });
    const lines = lined(got.marks).map((m) => ({ ...m }));
    Object.assign(f, { region, got, marks: lines, lines });
  }
  f.speed ||= { perMin: 5, how: "sample", at: new Date().toISOString() };
}
const stepper = (now) =>
  h(
    "div",
    { class: "stepper", role: "list" },
    ["stPhoto", "stCheck", "stSpeed", "stPrice"].map((w, i) =>
      h(
        "div",
        {
          role: "listitem",
          class: i < now ? "done" : i === now ? "now" : "",
          "aria-current": i === now ? "step" : null,
        },
        h("i"),
        t(w),
      ),
    ),
  );

// ---- 1. the photo ----
// asked once, before her first photo
export async function agreed() {
  if (settings().consent) return true;
  const teach = h("input", { type: "checkbox" });
  // someone who can't read it must be able to hear what she agrees to
  const words = () => [stop(t("consentTitle")), t("consent1"), t("consent2"), t("sayAgree")].join(" ");
  if (aloud()) read(words());
  const yes = await dialog({
    title: t("consentTitle"),
    body: [
      talk(words),
      h("p", {}, t("consent1")),
      h("p", {}, t("consent2")),
      h("label", { class: "check" }, teach, h("span", {}, t("consent3"))),
    ],
    ok: t("agree"),
    no: t("notNow"),
    value: () => ({ teach: teach.checked }),
  });
  quiet();
  if (!yes) return false;
  settings({ consent: true, teach: yes.teach });
  return true;
}
// camera and gallery on a phone, one button and drag-and-drop on a computer
export function photoButtons(take, { big = true } = {}) {
  const touch = matchMedia("(pointer: coarse)").matches;
  const pick = (cam) =>
    h("input", {
      type: "file",
      accept: "image/*",
      capture: cam ? "environment" : null,
      hidden: true,
      onchange: (e) => {
        const file = e.target.files[0];
        e.target.value = "";
        if (file) take(file);
      },
    });
  const cam = pick(true);
  const gal = pick(false);
  const open = async (i) => {
    if (await agreed()) i.click();
  };
  const k = big ? " big" : "";
  return [
    touch && btn(t("takePhoto"), () => open(cam), { kind: "primary" + k, ic: "camera" }),
    btn(t("gallery"), () => open(gal), { kind: (touch ? "" : "primary") + k, ic: "image" }),
    cam,
    gal,
  ];
}
function taken(photo) {
  f = { ...fresh(f.side), photo, speed: f.speed, name: f.name };
  go("measure/check");
}
// the camera that counts while she aims
async function liveStep(view) {
  view.classList.add("narrow", "aiming");
  const { default: live } = await import("./live.js");
  const speed = f.speed || (await all("speeds"))[0];
  return live(view, { back: f.side === "back", speed, take: taken });
}
function photoStep(view) {
  view.classList.add("narrow");
  const back = f?.side === "back";
  if (!back) f = fresh();
  warm().catch(() => {});
  tell(() => t(back ? "sayBack" : "sayPhoto"));
  const wait = h("p", { class: "note", hidden: true, role: "status" });
  const take = async (file) => {
    wait.hidden = false;
    wait.className = "note";
    wait.textContent = t("opening");
    try {
      taken(await openPhoto(file));
    } catch (e) {
      console.warn(e);
      wait.className = "note bad";
      wait.textContent = t(whyShut(file));
      tell(() => wait.textContent);
    }
  };
  const [shoot, pick, ...rest] = photoButtons(take);
  const live =
    !!navigator.mediaDevices?.getUserMedia &&
    btn(t("liveBtn"), async () => (await agreed()) && go("measure/live"), { kind: "big", ic: "video" });
  view.append(
    h(
      "div",
      { class: "pagehead" },
      h("div", {}, h("h1", {}, t(back ? "photoBack" : "photoTitle")), back && h("p", {}, t("photoBack2"))),
    ),
    h(
      "ul",
      { class: "tips" },
      [
        ["flat", "tipFlat"],
        ["sun", "tipLight"],
        ["frame", "tipFill"],
      ].map(([i, w]) => h("li", {}, icon(i, "l"), t(w))),
    ),
    h("div", { class: "row stack" }, shoot, shoot && live, pick, !shoot && live, ...rest),
    h("p", { class: "small faint", style: "margin-top:12px" }, t("local")),
    wait,
    (!back &&
      h(
        "section",
        { class: "card", style: "margin-top:26px" },
        h("div", { class: "card-h" }, h("h2", {}, t("sampleTitle"))),
        h(
          "div",
          { class: "card-b" },
          h("p", { class: "muted" }, t("sampleText")),
          h(
            "div",
            { class: "samples" },
            [...SAMPLES, BACK].map((s, i) =>
              h(
                "a",
                { href: "#/measure/sample/" + (s === BACK ? "back" : i) },
                h("img", { src: s.src, alt: t("samplePhoto") + " " + (i + 1), loading: "lazy" }),
                h("span", {}, s.name[getLang()]),
              ),
            ),
          ),
          h(
            "p",
            { class: "small faint", style: "margin-top:10px" },
            t("sampleBy", { by: CREDITS.map((c) => c.by).join("; ") }),
          ),
        ),
      )) ||
      "",
    (back &&
      f.demo &&
      h(
        "section",
        { class: "card", style: "margin-top:26px" },
        h("div", { class: "card-h" }, h("h2", {}, t("noCloth"))),
        h(
          "div",
          { class: "card-b" },
          h("p", { class: "muted" }, t("noCloth2")),
          h(
            "div",
            { class: "samples" },
            h(
              "a",
              { href: "#/measure/sample/back" },
              h("img", { src: BACK.src, alt: t("samplePhoto"), loading: "lazy" }),
              h("span", {}, BACK.name[getLang()]),
            ),
          ),
          h("p", { class: "small faint", style: "margin-top:10px" }, t("sampleBy", { by: BACK.by })),
        ),
      )) ||
      "",
  );
  const drop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (e.type === "drop" && file) agreed().then((y) => y && take(file));
  };
  addEventListener("dragover", drop);
  addEventListener("drop", drop);
  return () => {
    removeEventListener("dragover", drop);
    removeEventListener("drop", drop);
  };
}

// ---- 2. the count ----
function checkStep(view) {
  let mode = f.by === "hand" ? "add" : "pick";
  let busy = false;
  let gone = false;
  // a quick count needs no word about the waiting
  let slow = false;
  const b = board({
    photo: f.photo,
    mode,
    tall: 0.58,
    label: t("checkTitle"),
    onTap,
    onRound: (poly) => mode === "pick" && choose({ poly }),
  });
  const side = h("div", { class: "checkside", "aria-live": "polite" });
  const tools = h("div", { class: "tools" });
  const bar = h("div", { class: "actbar" });
  view.append(h("div", { class: "split check" }, h("div", {}, b.el, tools), h("div", {}, side, bar)));

  const box = () => (f.region ? boxOf(f.region) : null);
  const room = () => {
    const q = box();
    const r = q && 0.9 * Math.max(q.w, q.h);
    return q && { x: q.x - r, y: q.y - r, w: q.w + 2 * r, h: q.h + 2 * r };
  };
  const refused = () => f.by !== "hand" && f.got && !["ok", "check"].includes(f.got.flag);
  const no = () =>
    ({
      tight: ["tightTitle", f.side === "back" ? "backTight" : "tightText"],
      blur: ["blurTitle", "blurText"],
      far: ["farTitle", "farText"],
    })[f.got.flag] || ["noneTitle", "noneText"];
  const sure = () =>
    f.got.flag === "ok"
      ? t("sureOk")
      : t(f.got.hazy ? "sureSoft" : f.got.rows ? "sureRows" : "sureCheck", {
          n: Math.round(f.got.second / f.per),
        });
  const where = () => t(f.parts > 1 ? "inParts" : f.region ? "inFlower" : "inPhoto", { n: f.parts });
  const words = () => {
    if (f.by === "hand") return t("handHint") + " " + t("sayHand");
    if (busy || !f.got) return slow ? stop(t("counting")) : "";
    if (refused()) {
      const [a, z] = no();
      const tight = f.got.flag === "tight" && f.side !== "back";
      return (tight ? t("sayTight") : stop(t(a)) + " " + t(z)) + " " + t("sayGo");
    }
    const n = t("sayN", { n: f.marks.length, where: where() });
    if (f.apart && !f.region) return n + " " + t("drawRound");
    return [n, f.got.flag === "ok" ? "" : sure(), t("sayLines")].filter(Boolean).join(" ");
  };
  tell(words);
  // no count: the whole photo again, so she can see what else to choose
  const now = (more) =>
    refused()
      ? { region: null, marks: [], focus: null }
      : { region: f.region, marks: f.marks, focus: more ? room() : box() };
  // when the main flower is too tight to count, a count of the whole photo can't be right either
  const wholeOk = () => f.whole && ["ok", "check"].includes(f.whole.flag) && !f.tight;
  function setMode(m) {
    mode = m;
    if (m !== "pick") f.adding = false;
    b.set({ mode: m });
    paint();
  }
  function paint() {
    if (gone) return;
    const hand = f.by === "hand";
    const n = f.marks.length;
    const shut = refused();
    const ready = !busy && (f.got || hand);
    b.pill(ready && !shut ? n : null, ready && !shut ? t(hand ? "handN" : "stitchesWord") : "");
    tools.replaceChildren(
      ...(ready && !shut
        ? [
            h(
              "div",
              { class: "seg full", role: "group", "aria-label": t("checkTitle") },
              (hand
                ? [
                    ["add", "modeAdd"],
                    ["cut", "modeCut"],
                  ]
                : [
                    ["pick", "modePick"],
                    ["add", "modeAdd"],
                    ["cut", "modeCut"],
                  ]
              ).map(([m, w]) =>
                h(
                  "button",
                  { type: "button", "aria-pressed": String(mode === m), onclick: () => setMode(m) },
                  t(w),
                ),
              ),
            ),
            btn(t("undo"), undo, { ic: "undo", disabled: !f.undo.length }),
          ]
        : ready
          ? [h("p", { class: "small muted" }, t(f.apart ? "drawAgain" : "hintPick"))]
          : []),
    );
    side.replaceChildren();
    bar.replaceChildren();
    if (!ready) {
      side.append(h("h1", { class: "mid" }, t("checkTitle")), h("p", { class: "muted" }, t("counting")));
      return;
    }
    if (shut) {
      const k = f.got.flag;
      const back = f.side === "back";
      const [a, z] = no();
      side.append(
        h(
          "section",
          { class: "card refuse" },
          h(
            "div",
            { class: "card-b" },
            h("h1", { class: "mid" }, t(a)),
            h("p", { class: "muted" }, t(z)),
            !["blur", "far"].includes(k) &&
              !back &&
              (!f.region?.drawn || f.got.big) &&
              h("p", { class: "muted", style: "margin-top:10px" }, t("tightPart")),
            k === "tight" && listen(() => t("sayTight")),
            f.region &&
              wholeOk() &&
              h(
                "p",
                { style: "margin-top:10px" },
                btn(t("wholePhoto"), () => choose({ whole: true }), { kind: "link" }),
              ),
          ),
        ),
      );
      bar.append(
        ...(k === "tight" && !back
          ? [
              btn(t("handCount"), byHand, { ic: "hand" }),
              btn(
                t("takeBack"),
                () => {
                  f = { ...fresh("back", !!f.credit), speed: f.speed, name: f.name };
                  go("measure");
                },
                { kind: "primary", ic: "flip" },
              ),
            ]
          : k === "tight"
            ? [
                btn(t("retake"), () => go("measure"), { ic: "camera" }),
                btn(t("handCount"), byHand, { kind: "primary", ic: "hand" }),
              ]
            : [
                btn(t("handCount"), byHand, { ic: "hand" }),
                btn(
                  t("retake"),
                  () => {
                    f = { ...fresh(f.side, !!f.credit), speed: f.speed };
                    go("measure");
                  },
                  { kind: "primary", ic: "camera" },
                ),
              ]),
      );
      return;
    }
    const hint = { pick: "hintPick", add: hand ? "handHint" : "hintAdd", cut: "hintCut" }[mode];
    add(side, [
      h("h1", { class: "mid" }, t(hand ? "countHand" : "checkTitle"), " ", f.credit && sampleTag()),
      h("p", { class: "muted" }, hand ? t("handHint") : t("checkSub")),
      h(
        "div",
        { class: "bigfig", style: "margin-top:16px" },
        String(n),
        " ",
        h("small", {}, t("stitchesWord") + " " + where()),
      ),
      !hand &&
        h(
          "p",
          { class: "note" + (f.got.flag === "ok" ? " ok" : "") },
          sure(),
          fixes() ? " " + t("fixed", { n: fixes() }) : "",
        ),
      !hand &&
        f.got.rows &&
        h(
          "div",
          { class: "row", style: "margin-top:12px" },
          h("span", {}, t("perLines")),
          h(
            "div",
            { class: "seg", role: "group", "aria-label": t("perLines") },
            [1, 2, 3].map((k) =>
              h(
                "button",
                { type: "button", "aria-pressed": String(f.per === k), onclick: () => strands(k) },
                String(k),
              ),
            ),
          ),
        ),
      // add() leaves out what does not apply. append() would write the word "false" or "undefined"
      !hand &&
        (f.adding
          ? h("p", { class: "note", style: "margin-top:12px" }, t("partHint"))
          : f.apart && mode === "pick"
            ? h("p", { class: "note", style: "margin-top:12px" }, t(f.region ? "drawAgain" : "drawRound"))
            : h("p", { class: "small muted", style: "margin-top:12px" }, t(hint))),
      !hand &&
        f.region &&
        h(
          "p",
          { class: "links", style: "margin-top:10px" },
          btn(
            t(f.adding ? "partStop" : "partAdd"),
            () => {
              f.adding = !f.adding;
              b.set({ focus: f.adding ? room() : box() });
              setMode("pick");
            },
            { kind: "link" },
          ),
          wholeOk() && btn(t("wholePhoto"), () => choose({ whole: true }), { kind: "link" }),
        ),
    ]);
    bar.append(
      btn(
        t("retake"),
        () => {
          f = { ...fresh(f.side, !!f.credit), speed: f.speed };
          go("measure");
        },
        { ic: "camera" },
      ),
      btn(
        t("right"),
        () => (f.marks.length < (hand ? RULES.minMarks : 1) ? toast(t("needCount")) : go("measure/speed")),
        { kind: "primary", ic: "check" },
      ),
    );
  }
  function byHand() {
    f.by = "hand";
    f.marks = [];
    f.undo = [];
    f.parts = f.per = 1;
    f.adding = false;
    mode = "add";
    b.set({ marks: f.marks, mode, region: f.region, focus: box() });
    paint();
    tell(words);
  }
  function onTap(x, y, px) {
    if (busy) return;
    if (mode === "pick") {
      if (!f.whole) return;
      if (f.apart) return toast(t("drawRound"));
      const i = nearest(f.whole.all, x, y, px * 1.6);
      const g = i >= 0 && f.groups.find((k) => k.idx.includes(i));
      if (g) choose({ group: g });
      return;
    }
    if (refused()) return;
    if (mode === "add") {
      const m = (f.by !== "hand" && like(f.marks.length ? f.marks : f.whole?.all || [], x, y)) || {
        x,
        y,
        t: 0,
        L: 1,
        w: f.photo.width / 110,
        p: 1,
        dot: true,
        hand: true,
      };
      f.marks = [...f.marks, m];
      f.undo.push({ add: m });
      navigator.vibrate?.(8);
    } else {
      const i = nearest(f.marks, x, y, px);
      if (i < 0) return;
      const m = f.marks[i];
      f.marks = f.marks.filter((q) => q !== m);
      f.undo.push({ cut: m, i });
    }
    b.set({ marks: f.marks });
    paint();
  }
  // sewn with two or three strands: neighbours become one stitch
  function strands(k) {
    if (busy || k === f.per) return;
    f.undo.push({ was: { per: f.per, marks: f.marks } });
    f.marks = bundle(f.lines, k);
    f.per = k;
    b.set({ marks: f.marks });
    paint();
  }
  function undo() {
    const u = f.undo.pop();
    if (!u) return;
    if (u.was) {
      Object.assign(f, u.was);
      if (u.was.region) b.set({ region: f.region, focus: box() });
    } else if (u.add) f.marks = f.marks.filter((m) => m !== u.add);
    else f.marks = [...f.marks.slice(0, u.i), u.cut, ...f.marks.slice(u.i)];
    b.set({ marks: f.marks });
    paint();
  }

  // counts the flower or part she chose. While she is adding, its stitches are added to those she has
  async function choose({ group, poly, whole }) {
    // a scribble with nothing inside it
    if (busy || !f.whole) return;
    const w = f.photo.width;
    const hh = f.photo.height;
    const region = whole ? null : poly ? regionFrom(poly, w, hh) : regionOf(f.whole.all, group.idx, w, hh);
    const bx = region && boxOf(region);
    if (!bx && !whole) return toast(t("hintPick"));
    busy = true;
    const more = f.adding && !whole && f.region;
    const from = f.whole.width ? (f.whole.scale * RULES.want) / f.whole.width : 0;
    b.busy(t("counting"));
    paint();
    try {
      if (region && !more) b.set({ region, marks: [], focus: bx });
      // the first count is of the flower Sooi picked by itself
      const r = whole ? f.whole : await count(f.photo, { area: around(bx, f.photo), region, from });
      if (gone) return;
      if (group && !f.got) f.tight = r.flag === "tight";
      if (more) {
        const good = ["ok", "check"].includes(r.flag);
        const part = good
          ? lined(r.marks.filter((m) => !within(f.region, m.x, m.y))).map((m) => ({ ...m }))
          : [];
        if (!part.length) toast(t(good ? "partSame" : "partTight"));
        else {
          const { region: had, got, parts, marks, lines } = f;
          for (const m of part) if (m.row != null) m.row += 1000 * parts;
          f.undo.push({ was: { region: had, got, parts, marks, lines } });
          Object.assign(f, {
            marks: [...marks, ...bundle(part, f.per)],
            lines: [...lines, ...part],
            region: join(had, region),
            parts: parts + 1,
            got: {
              ...got,
              count: got.count + part.length,
              second: got.second + Math.round((r.second * part.length) / r.count),
              flag: got.flag === "ok" && r.flag === "ok" ? "ok" : "check",
              hazy: got.hazy || r.hazy,
              rows: got.rows || r.rows,
            },
          });
        }
      } else {
        const lines = lined(r.marks).map((m) => ({ ...m }));
        Object.assign(f, {
          region,
          got: r,
          marks: lines,
          lines,
          undo: [],
          parts: 1,
          per: 1,
          adding: false,
          by: "sooi",
        });
      }
    } catch (e) {
      console.error(e);
      toast(t("failed"));
    }
    busy = false;
    b.busy(null);
    if (gone) return;
    b.set(now(more));
    paint();
    tell(words);
    if (!refused() && !more) await b.reveal((k) => b.pill(k, t("stitchesWord")));
  }
  async function first() {
    if (f.got || f.by === "hand") {
      b.set(now());
      return paint();
    }
    busy = true;
    b.busy(t("counting"));
    paint();
    let there = false;
    warm().then(
      () => {
        there = true;
        if (busy && !gone) b.busy(t("counting"));
      },
      () => {},
    );
    setTimeout(() => {
      if (!busy || gone) return;
      if (!there) b.busy(t("starting"));
      slow = true;
      tell(words);
    }, 1200);
    try {
      f.whole = await count(f.photo, { maps: true });
    } catch (e) {
      console.error(e);
      b.busy(null);
      side.replaceChildren(h("p", { class: "note bad" }, t("failed")));
      return;
    }
    if (gone) return;
    busy = false;
    f.groups = flowers(f.whole.all, f.whole.thread);
    f.apart = f.side === "back" || apart(f.groups);
    const main = !f.apart && middleFlower(f.groups, f.photo.width, f.photo.height);
    if (main && !["none", "far"].includes(f.whole.flag)) return choose({ group: main });
    f.got = f.whole;
    f.marks = f.whole.marks;
    f.region = null;
    b.busy(null);
    b.set({ marks: refused() ? [] : f.marks });
    paint();
    tell(words);
  }
  // the tour's "Draw it for me"
  const lead = async ({ detail }) => {
    while (busy && !gone) await new Promise((r) => setTimeout(r, 100));
    if (gone || !f.whole || f.by === "hand") return;
    if (mode !== "pick") setMode("pick");
    b.trace(detail);
  };
  addEventListener("sooi-draw", lead);
  view.addEventListener("shown", () => first(), { once: true });
  return () => {
    gone = true;
    removeEventListener("sooi-draw", lead);
    b.end();
  };
}

// ---- 3. her speed ----
function speedStep(view) {
  view.classList.add("narrow");
  const host = h("div");
  view.append(
    h("div", { class: "pagehead" }, h("div", {}, h("h1", {}, t("speedTitle")), h("p", {}, t("speedSub")))),
    host,
  );
  return speedPicker(host, {
    sample: !!f.credit,
    ok: (s) => {
      f.speed = s;
      go("measure/price");
    },
  });
}

// ---- 4. the price ----
// the read-aloud button; words() gives the sentence in the language on screen
export function listen(words, kind = "") {
  let on = false;
  const b = btn(
    t("hear"),
    async () => {
      if (on) return hush();
      on = true;
      b.lastChild.textContent = t("stopHear");
      const r = await say(words(), getLang());
      on = false;
      b.lastChild.textContent = t("hear");
      if (r === "none") toast(t("noVoice"));
    },
    { ic: "sound", kind },
  );
  return b;
}
export function sumOf(n, perMin, w, p) {
  return h(
    "dl",
    { class: "kv" },
    h("dt", {}, t("sum1", { c: n, r: one(perMin) })),
    h("dd", {}, time(p.minutes)),
    h("dt", {}, t("sum2", { w: rs(w.hour, 2) })),
    h("dd", {}, rs(p.base, 2)),
    h("dt", {}, t("sum3")),
    h("dd", {}, rs(p.full, 2)),
    h("dt", { class: "tot" }, t("sum4")),
    h("dd", { class: "tot" }, rs(p.ask)),
  );
}
export function offerNote(offer, minutes, w = wage()) {
  const pay = paysADay(offer, minutes);
  const min = Math.round(w.day);
  const good = fair(pay, w);
  return h(
    "p",
    { class: "note " + (good ? "ok" : "bad") },
    t(good ? "offerOk" : "offerLow", {
      offer: rs(offer, offer % 1 ? 2 : 0),
      pay: rs(pay),
      gap: rs(min - pay),
      min: rs(min),
    }),
  );
}
// takes 8, "Rs 8" and "८"
export const digits = (s) => {
  const v = parseFloat(
    String(s)
      .replace(/[०-९]/g, (d) => "०१२३४५६७८९".indexOf(d))
      .replace(/[^\d.]/g, ""),
  );
  return Number.isFinite(v) ? v : null;
};
async function priceStep(view) {
  const w = wage();
  const n = f.marks.length;
  const p = price(n, f.speed.perMin, w);
  const sample = f.credit || f.speed.how === "sample";
  const said = h("div", { "aria-live": "polite" });
  const whole = h("div", { "aria-live": "polite" });
  const nth = (await all("flowers")).length + 1;
  f.name ||= t("nameDefault", { n: nth });
  const ask = () => t("say", { c: n, m: Math.max(1, Math.round(p.minutes)), ask: p.ask });
  tell(() => ask() + " " + t("sayShow"));
  const offered = () => {
    const v = digits(offer.value);
    f.offer = v;
    said.replaceChildren(v == null ? "" : offerNote(v, p.minutes, w));
  };
  const piece = () => {
    const v = Math.round(digits(many.value) || 0);
    f.many = v || null;
    const q = v > 0 && pieces(v, n, f.speed.perMin, w);
    whole.replaceChildren(
      q
        ? h(
            "p",
            { class: "note" },
            t("wholeOut", {
              n: v.toLocaleString("en-IN"),
              one: rs(q.one, 2),
              ask: rs(q.ask),
              time: time(q.minutes),
            }),
          )
        : "",
    );
  };
  const offer = h("input", {
    type: "text",
    inputmode: "decimal",
    autocomplete: "off",
    value: String(f.offer ?? ""),
    oninput: offered,
  });
  const many = h("input", {
    type: "text",
    inputmode: "numeric",
    autocomplete: "off",
    value: String(f.many ?? ""),
    oninput: piece,
  });
  const name = h("input", {
    type: "text",
    maxlength: 60,
    value: f.name,
    oninput: () => (f.name = name.value),
  });
  view.append(
    h(
      "div",
      { class: "split" },
      h(
        "div",
        {},
        h(
          "section",
          { class: "ask" },
          h("h1", { class: "k" }, t("askLeast")),
          h("div", { class: "v" }, rs(p.ask), " ", h("small", {}, t("aFlower"))),
          listen(ask),
        ),
        sample && h("p", { class: "note", style: "margin-bottom:20px" }, sampleTag(), " ", t("sampleNote")),
        h(
          "section",
          { class: "card" },
          h("div", { class: "card-h" }, h("h2", {}, t("sumTitle"))),
          h(
            "div",
            { class: "card-b" },
            sumOf(n, f.speed.perMin, w, p),
            h(
              "p",
              { class: "small faint", style: "margin-top:14px" },
              w.own ? t("own", { w: rs(w.day, 2) }) : t("wageNote"),
            ),
            h("p", { class: "small faint", style: "margin-top:6px" }, t("threadNote")),
          ),
        ),
      ),
      h(
        "div",
        {},
        h(
          "section",
          { class: "card" },
          h("div", { class: "card-h" }, h("h2", {}, t("offerTitle"))),
          h("div", { class: "card-b" }, field(t("offerLabel"), offer), said),
        ),
        h(
          "section",
          { class: "card" },
          h("div", { class: "card-h" }, h("h2", {}, t("wholeTitle"))),
          h("div", { class: "card-b" }, field(t("wholeLabel"), many), whole),
        ),
        h("section", { class: "card" }, h("div", { class: "card-b" }, field(t("nameLabel"), name))),
        h(
          "div",
          { class: "actbar" },
          btn(t("keep"), () => keep("work/"), { ic: "save" }),
          btn(t("keepProof"), () => keep("paper/proof/"), { kind: "primary", ic: "image" }),
        ),
      ),
    ),
  );
  offered();
  piece();
  let saving = false;
  const keep = async (to) => {
    if (saving) return;
    saving = true;
    go(to + (await keepFlower()));
  };
}
async function keepFlower() {
  // puts the flower in hand with her others and gives back its number
  const w = wage();
  const n = f.marks.length;
  const p = price(n, f.speed.perMin, w);
  const sample = f.credit || f.speed.how === "sample";
  const nth = (await all("flowers")).length + 1;
  const k = id();
  const small = shrinkTo(f.photo, f.photo.width, f.photo.height, 1600);
  const q = small.width / f.photo.width;
  const ms = f.marks.map((m) => ({
    x: +(m.x * q).toFixed(1),
    y: +(m.y * q).toFixed(1),
    t: +m.t.toFixed(3),
    L: +(m.L * q).toFixed(1),
    w: +(m.w * q).toFixed(1),
    ...(m.hand && { hand: true }),
    ...(m.dot && { dot: true }),
  }));
  const region = f.region && { ...f.region, cell: f.region.cell * q };
  const bx = region ? boxOf(region) : null;
  await put("photos", { id: k, blob: await toBlob(small), region });
  await put("flowers", {
    id: k,
    at: new Date().toISOString(),
    name: f.name.trim() || t("nameDefault", { n: nth }),
    w: small.width,
    h: small.height,
    box: bx,
    marks: ms,
    count: n,
    by: f.by,
    ai: f.got?.count ?? null,
    second: f.got?.second ?? null,
    flag: f.got?.flag ?? null,
    side: f.side,
    parts: f.parts,
    rows: !!f.got?.rows,
    per: f.per,
    fixes: fixes(),
    teach: settings().teach && fixes() > 0,
    speed: f.speed,
    minutes: p.minutes,
    wageDay: w.day,
    ask: p.ask,
    offer: f.offer,
    many: f.many,
    status: f.offer == null ? "measured" : "asked",
    sample: !!sample,
    credit: f.credit && { by: f.credit.by, licence: f.credit.licence, drawn: !!f.credit.drawn },
    thumb: thumb(small, bx, ms),
  });
  f = null;
  return k;
}
