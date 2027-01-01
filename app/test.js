// Sooi's count against a count by hand, cloth by cloth. The hand count is typed first, so the machine's
// answer can't sway it.
import { h, btn, dialog, field, toast, sampleTag } from "../shared/ui.js";
import { t, day } from "../shared/words.js";
import { all, put, del, id } from "../shared/store.js";
import { count, around, warm } from "../engine/counter.js";
import { flowers, middleFlower, regionOf, regionFrom, boxOf, mean, RULES } from "../engine/count.js";
import { photoButtons, digits } from "./measure.js";
import { openPhoto, whyShut, thumb } from "./photo.js";
import { board, nearest } from "./board.js";
import { go, render } from "./main.js";
const pct = (v) => (Math.round(v * 1000) / 10).toLocaleString("en-IN", { maximumFractionDigits: 1 }) + "%";
let photo = null;

export default async function (view, [step]) {
  if (step === "new") return add(view);
  photo = null;
  return list(view);
}
async function list(view) {
  const rows = await all("tests");
  const read = rows.filter((r) => !r.refused);
  const miss = read.map((r) => Math.abs(r.sooi - r.hand) / r.hand);
  const kpi = (l, n, s) =>
    h(
      "div",
      { class: "kpi" },
      h("div", { class: "l" }, l),
      h("div", { class: "n" }, n),
      s && h("div", { class: "s" }, s),
    );
  view.append(
    h(
      "div",
      { class: "pagehead" },
      h("div", {}, h("h1", {}, t("testTitle")), h("p", {}, t("testSub"))),
      h(
        "div",
        { class: "acts" },
        btn(t("testAdd"), null, { kind: "primary", ic: "target", href: "#/test/new" }),
      ),
    ),
    h(
      "div",
      { class: "kpis" },
      kpi(t("testCloths"), String(rows.length)),
      kpi(t("testMiss"), miss.length ? pct(mean(miss)) : "–"),
      kpi(t("testWorst"), miss.length ? pct(Math.max(...miss)) : "–"),
      kpi(t("testGoal"), "10%", t("testGoal2")),
    ),
    h(
      "div",
      { class: "table" },
      rows.length
        ? [
            h(
              "div",
              { class: "tr tests head" },
              h("span", {}, t("testName")),
              h("span", { class: "n" }, t("colHand")),
              h("span", { class: "n" }, t("colSooi")),
              h("span", { class: "n" }, t("colMiss")),
              h("span"),
            ),
            rows.map((r) =>
              h(
                "div",
                { class: "tr tests" },
                h(
                  "span",
                  { class: "c withpic" },
                  h("img", { class: "thumb", src: r.thumb, alt: "" }),
                  h("span", {}, h("b", {}, r.name), h("small", {}, day(r.at))),
                ),
                h("span", { class: "n" }, String(r.hand)),
                h(
                  "span",
                  { class: "n" },
                  r.refused ? h("span", { class: "status" }, t("refused")) : String(r.sooi),
                ),
                h("span", { class: "n" }, r.refused ? "" : pct(Math.abs(r.sooi - r.hand) / r.hand)),
                btn(
                  "",
                  async () => {
                    await del("tests", r.id);
                    render(true);
                  },
                  { kind: "small icon", ic: "trash", "aria-label": t("del") + " " + r.name, title: t("del") },
                ),
              ),
            ),
          ]
        : h("div", { class: "state" }, h("b", {}, t("testNone")), h("p", {}, t("testNone2"))),
    ),
  );
}
function add(view) {
  view.append(h("nav", { class: "bc" }, h("a", { href: "#/test" }, t("testTitle")), " / ", t("testAdd")));
  const head = h(
    "div",
    { class: "pagehead" },
    h("div", {}, h("h1", {}, t("testAdd")), h("p", {}, t("testHow"))),
  );
  view.append(head);
  if (!photo) {
    view.classList.add("narrow");
    warm().catch(() => {});
    view.append(
      h(
        "div",
        { class: "row stack" },
        photoButtons(async (file) => {
          try {
            photo = await openPhoto(file);
            render();
          } catch {
            toast(t(whyShut(file)));
          }
        }),
      ),
    );
    return;
  }
  let whole = null;
  let groups = [];
  let got = null;
  let region = null;
  let busy = false;
  let gone = false;
  const b = board({
    photo,
    mode: "pick",
    tall: 0.58,
    label: t("testAdd"),
    onTap: (x, y, px) => {
      if (busy || !whole) return;
      const i = nearest(whole.all, x, y, px * 1.6);
      const g = i >= 0 && groups.find((k) => k.idx.includes(i));
      if (g) look(regionOf(whole.all, g.idx, photo.width, photo.height));
    },
    onRound: (poly) => !busy && whole && look(regionFrom(poly, photo.width, photo.height)),
  });
  const name = h("input", { type: "text", maxlength: 60 });
  const hand = h("input", { type: "text", inputmode: "numeric", autocomplete: "off" });
  const out = h("div", { "aria-live": "polite" });
  const ready = btn(t("testReveal"), show, { kind: "primary wide", disabled: true });
  view.append(
    h(
      "div",
      { class: "split check" },
      h("div", {}, b.el, h("p", { class: "small muted", style: "margin-top:12px" }, t("hintPick"))),
      h(
        "section",
        { class: "card" },
        h("div", { class: "card-b" }, field(t("testName"), name), field(t("testHand"), hand), ready, out),
      ),
    ),
  );
  async function look(g) {
    const bx = boxOf(g);
    if (!bx) return toast(t("hintPick"));
    busy = true;
    ready.disabled = true;
    region = g;
    b.set({ region: g, marks: [], focus: bx });
    try {
      got = await count(photo, {
        area: around(bx, photo),
        region: g,
        from: whole.width ? (whole.scale * RULES.want) / whole.width : 0,
      });
    } catch (e) {
      console.error(e);
      got = null;
      toast(t("failed"));
    }
    busy = false;
    if (!gone) ready.disabled = !got;
  }
  async function first() {
    b.busy(t("counting"));
    whole = await count(photo, { maps: true });
    if (gone) return;
    b.busy(null);
    groups = flowers(whole.all, whole.thread);
    const m = middleFlower(groups, photo.width, photo.height);
    if (m) return look(regionOf(whole.all, m.idx, photo.width, photo.height));
    got = whole;
    ready.disabled = false;
  }
  async function show() {
    const n = Math.round(digits(hand.value) || 0);
    if (!(n > 0) || !got) {
      hand.focus();
      return;
    }
    const no = !["ok", "check"].includes(got.flag);
    const ms = no ? [] : got.marks;
    hand.disabled = true;
    ready.remove();
    b.set({ marks: ms });
    b.pill(no ? t("refused") : got.count, no ? "" : t("stitchesWord"));
    b.reveal((k) => !no && b.pill(k, t("stitchesWord")));
    out.replaceChildren(
      h(
        "p",
        { class: "note " + (no ? "" : Math.abs(got.count - n) / n <= 0.1 ? "ok" : "bad") },
        no
          ? t(got.flag + "Title")
          : t("testResult", { h: n, s: got.count, m: pct(Math.abs(got.count - n) / n) }),
      ),
      h(
        "div",
        { class: "row", style: "margin-top:14px" },
        btn(
          t("save"),
          async () => {
            await put("tests", {
              id: id(),
              at: new Date().toISOString(),
              name: name.value.trim() || t("colName"),
              hand: n,
              sooi: got.count,
              second: got.second,
              flag: got.flag,
              refused: no,
              thumb: thumb(photo, region && boxOf(region), ms),
            });
            go("test");
          },
          { kind: "primary", ic: "save" },
        ),
      ),
    );
  }
  view.addEventListener(
    "shown",
    () =>
      first().catch((e) => {
        console.error(e);
        toast(t("failed"));
      }),
    { once: true },
  );
  return () => {
    gone = true;
    b.end();
  };
}
