// Every flower she measured, and one flower in detail: the photo, the price, the offer, and the papers made
// from it.
import { h, icon, btn, dialog, toast, field, sampleTag } from "../shared/ui.js";
import { t, day } from "../shared/words.js";
import { all, get, put, del } from "../shared/store.js";
import { rs, one, fair } from "../shared/price.js";
import { board, nearest } from "./board.js";
import { openPhoto } from "./photo.js";
import { go, render } from "./main.js";
import { listen, sumOf, offerNote, digits } from "./measure.js";
import { wage, dayPay, low, table, time, how, state, credit } from "./common.js";
import { tell } from "./aloud.js";
let pick = "all";
let find = "";

export default async function (view, [id]) {
  return id ? one1(view, id) : list(view);
}

async function list(view) {
  const rows = await all("flowers");
  const min = rs(Math.round(wage().day));
  const out = h("div", { "aria-live": "polite" });
  const tests = { all: () => true, low, none: (f) => f.offer == null };
  const paint = () => {
    const q = find.trim().toLowerCase();
    const got = rows.filter((f) => tests[pick](f) && f.name.toLowerCase().includes(q));
    seg
      .querySelectorAll("button")
      .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.k === pick)));
    out.replaceChildren(
      h(
        "div",
        { class: "table" },
        got.length
          ? table(got)
          : h(
              "div",
              { class: "state" },
              h("b", {}, t(rows.length ? "noneMatch" : "noWork")),
              h("p", {}, t(rows.length ? "noneMatch2" : "noWork2")),
              !rows.length && btn(t("trySample"), null, { href: "#/measure/sample", ic: "image" }),
            ),
      ),
    );
  };
  const seg = h(
    "div",
    { class: "seg", role: "group" },
    [
      ["all", t("fAll")],
      ["low", t("fLow", { min })],
      ["none", t("fOpen")],
    ].map(([k, w]) =>
      h(
        "button",
        {
          type: "button",
          "data-k": k,
          onclick: () => {
            pick = k;
            paint();
          },
        },
        w,
      ),
    ),
  );
  view.append(
    h(
      "div",
      { class: "pagehead" },
      h("div", {}, h("h1", {}, t("work")), h("p", {}, t("workSub"))),
      h(
        "div",
        { class: "acts" },
        btn(t("measureFlower"), null, { kind: "primary", ic: "camera", href: "#/measure" }),
      ),
    ),
    h(
      "div",
      { class: "filterbar" },
      seg,
      h("span", { class: "grow" }),
      h("input", {
        class: "inp",
        type: "search",
        placeholder: t("find"),
        "aria-label": t("find"),
        value: find,
        oninput: (e) => {
          find = e.target.value;
          paint();
        },
      }),
    ),
    out,
  );
  paint();
}

const STEPS = ["measured", "asked", "agreed", "paid"];
async function one1(view, id) {
  const f = await get("flowers", id);
  const p = f && (await get("photos", id));
  if (!f || !p) {
    view.append(
      h("div", { class: "state" }, h("b", {}, t("gone")), btn(t("work"), null, { href: "#/work" })),
    );
    return;
  }
  const photo = await openPhoto(p.blob, 1600);
  const w = {
    ...wage(),
    ...(f.wageDay !== wage().day && { day: f.wageDay, hour: Math.round((f.wageDay / 8) * 100) / 100 }),
  };
  const r = {
    minutes: f.minutes,
    base: Math.round((f.minutes / 60) * w.hour * 100) / 100,
    full: Math.round((f.minutes / 60) * w.hour * 120) / 100,
    ask: f.ask,
  };
  const now = STEPS.indexOf(f.status);
  const marks = f.marks.map((m) => ({ ...m }));
  const b = board({
    photo,
    marks,
    region: p.region,
    focus: f.box,
    tall: 0.6,
    label: f.name,
    onTap: (x, y, px) => {
      if (!counting) return;
      const i = nearest(marks, x, y, px);
      if (i < 0) return;
      marks[i].g = !marks[i].g;
      navigator.vibrate?.(8);
      b.set({ marks });
      tally();
    },
  });
  const under = h("div", { class: "tools" });
  let counting = false;
  const tally = () => {
    const n = marks.filter((m) => m.g).length;
    b.pill(counting ? `${n} / ${f.count}` : f.count, counting ? "" : t("stitchesWord"));
    under.replaceChildren(
      ...(counting
        ? [
            h(
              "p",
              { class: "small muted", style: "flex:1" },
              n ? t("recounted", { i: n, n: f.count }) : t("recount2"),
            ),
            btn(
              t("restart"),
              () => {
                marks.forEach((m) => delete m.g);
                b.set({ marks });
                tally();
              },
              { ic: "undo" },
            ),
            btn(t("done"), () => {
              counting = false;
              tally();
            }),
          ]
        : [
            btn(
              t("recount"),
              () => {
                counting = true;
                tally();
              },
              { ic: "hand" },
            ),
          ]),
    );
  };
  const change = async (v) => {
    Object.assign(f, v);
    await put("flowers", f);
    toast(t("saved"));
    render(true);
  };
  const rupees = async (title, start) => {
    const i = h("input", {
      type: "text",
      inputmode: "decimal",
      autocomplete: "off",
      value: String(start ?? ""),
    });
    return dialog({
      title,
      body: field(t("offerLabel"), i),
      ok: t("save"),
      check: () => (digits(i.value) > 0 ? null : t("offerBad")),
      value: () => digits(i.value),
    });
  };
  const offer = async () => {
    const v = await rupees(t("offerTitle"), f.offer);
    if (v) change({ offer: v, status: now < 1 ? "asked" : f.status });
  };
  const agree = async () => {
    const v = await rupees(t("setAgreed"), f.agreed ?? f.ask);
    if (v) change({ offer: v, agreed: v, status: "agreed" });
  };
  const fact = (a, v) => h("div", {}, h("small", {}, a), h("b", {}, v));
  const words = () => t("say", { c: f.count, m: Math.max(1, Math.round(f.minutes)), ask: f.ask });
  tell(() => words() + " " + t("sayShow"));
  view.append(
    h("nav", { class: "bc" }, h("a", { href: "#/work" }, t("work")), " / ", f.name),
    h(
      "div",
      { class: "pagehead" },
      h(
        "div",
        {},
        h("h1", {}, f.name, " ", f.sample && sampleTag()),
        h(
          "div",
          { class: "facts" },
          fact(t("colStitch"), String(f.count)),
          fact(t("recTime"), time(f.minutes)),
          fact(t("askLeast"), rs(f.ask)),
          f.offer != null && fact(t(f.agreed ? "pAgreed" : "colOffer"), rs(f.offer)),
          f.offer != null && fact(t("colPay"), rs(dayPay(f))),
        ),
      ),
      h(
        "div",
        { class: "acts" },
        btn(t("proofCard"), null, { kind: "primary", ic: "image", href: "#/paper/proof/" + id }),
      ),
    ),
    h(
      "div",
      { class: "stepper", role: "list" },
      ["pMeasured", "pAsked", "pAgreed", "pPaid"].map((k, i) =>
        h("div", { role: "listitem", class: i < now ? "done" : i === now ? "now" : "" }, h("i"), t(k)),
      ),
    ),
    h(
      "div",
      { class: "split" },
      h(
        "div",
        {},
        b.el,
        under,
        h(
          "p",
          { class: "small faint", style: "margin:14px 0 24px" },
          [
            t(f.by === "hand" ? "countedBy" : "counted"),
            f.parts > 1 ? t("inParts", { n: f.parts }) : null,
            f.fixes ? t("changedBy", { n: f.fixes }) : null,
            f.side === "back" ? t("fromBack") : null,
            day(f.at),
            credit(f.credit),
          ]
            .filter(Boolean)
            .join(" · "),
        ),
      ),
      h(
        "div",
        {},
        h(
          "section",
          { class: "card" },
          h("div", { class: "card-h" }, h("h2", {}, t("offerTitle"))),
          h(
            "div",
            { class: "card-b" },
            f.offer != null ? offerNote(f.offer, f.minutes, w) : h("p", { class: "muted" }, t("noOffer")),
            h(
              "div",
              { class: "row", style: "margin-top:14px" },
              now < 3 && btn(t(f.offer == null ? "save" : "update"), offer, { ic: "pen" }),
              now < 2 && btn(t("setAgreed"), agree, { ic: "check" }),
              now === 2 &&
                btn(t("setPaid"), () => change({ status: "paid" }), { kind: "primary", ic: "check" }),
            ),
          ),
        ),
        h(
          "section",
          { class: "card" },
          h("div", { class: "card-h" }, h("h2", {}, t("sumTitle"))),
          h(
            "div",
            { class: "card-b" },
            sumOf(f.count, f.speed.perMin, w, r),
            h("div", { class: "row", style: "margin-top:14px" }, listen(words)),
          ),
        ),
        h(
          "section",
          { class: "card papers" },
          h("div", { class: "card-h" }, h("h2", {}, t("papers"))),
          [
            ["proof", "image", "proofCard", "proofCard2"],
            ["tag", "tag", "shopTag", "shopTag2"],
            ["record", "file", "record", "record2"],
          ].map(([k, ic, a, z]) =>
            h(
              "a",
              { href: `#/paper/${k}/${id}` },
              icon(ic),
              h("span", {}, h("b", {}, t(a)), h("small", {}, t(z, { p: rs(k === "tag" ? 20 : 499) }))),
              icon("right"),
            ),
          ),
        ),
        h(
          "div",
          { class: "row" },
          btn(
            t("rename"),
            async () => {
              const i = h("input", { type: "text", maxlength: 60, value: f.name });
              const v = await dialog({
                title: t("rename"),
                body: field(t("nameLabel"), i),
                ok: t("save"),
                value: () => i.value.trim(),
              });
              if (v) change({ name: v });
            },
            { kind: "link" },
          ),
          btn(
            t("del"),
            async () => {
              if (
                await dialog({
                  title: t("delAsk"),
                  body: h("p", {}, t("delAsk2")),
                  ok: t("del"),
                  kind: "danger",
                })
              ) {
                await del("photos", id);
                await del("flowers", id);
                go("work");
              }
            },
            { kind: "link" },
          ),
        ),
      ),
    ),
  );
  tally();
  return () => b.end();
}
