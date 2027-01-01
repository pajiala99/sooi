// The group's orders, and what each one really pays for an 8-hour day.
import { h, btn, dialog, toast, field, sampleTag, save } from "../shared/ui.js";
import { t, getLang } from "../shared/words.js";
import { all, put, del, id } from "../shared/store.js";
import { price, paysADay, fair, rs, one } from "../shared/price.js";
import { render } from "./main.js";
import { digits } from "./measure.js";
import { wage } from "./common.js";

// invented names and orders, tagged SAMPLE wherever they show
const NAMES = {
  simran: ["Simran", "सिमरन"],
  kul: ["Kulwinder", "कुलविंदर"],
  param: ["Paramjit", "परमजीत"],
  rajni: ["Rajni", "रजनी"],
  harp: ["Harpreet", "हरप्रीत"],
  trader: ["Patiala trader", "पटियाला का व्यापारी"],
  shop: ["Craft shop, Chandigarh", "शिल्प की दुकान, चंडीगढ़"],
  bout: ["Boutique, Ludhiana", "बुटीक, लुधियाना"],
  star: ["Star flower", "तारा फूल"],
  wheat: ["Wheat border", "गेहूँ का बॉर्डर"],
  dia: ["Diamond", "हीरा"],
  leaf: ["Small leaf", "छोटी पत्ती"],
};
const SAMPLE = [
  ["simran", "trader", "star", 49, 5, 420, 8],
  ["kul", "shop", "star", 49, 6, 210, 13],
  ["param", "trader", "wheat", 64, 5.5, 300, 9],
  ["rajni", "bout", "dia", 88, 6, 160, 20],
  ["simran", "bout", "dia", 88, 5, 120, 20],
  ["harp", "trader", "leaf", 22, 5, 900, 3],
];
const sums = (o, w) => {
  const p = price(o.count, o.perMin, w);
  return {
    ...p,
    pay: paysADay(o.rate, p.minutes),
    ok: fair(paysADay(o.rate, p.minutes), w),
    hours: (p.minutes * o.flowers) / 60,
  };
};

const fill = async () => {
  const say = (k) => NAMES[k][getLang() === "hi" ? 1 : 0];
  for (const [i, [maker, buyer, design, count, perMin, fl, rate]] of SAMPLE.entries())
    await put("orders", {
      id: id() + i,
      at: new Date(Date.now() - i * 1000).toISOString(),
      maker: say(maker),
      buyer: say(buyer),
      design: say(design),
      count,
      perMin,
      flowers: fl,
      rate,
      sample: true,
    });
};

// #/group/sample shows the sample group at once, unless there are orders already
export default async function (view, [what]) {
  if (what === "sample") {
    if (!(await all("orders")).length) await fill();
    history.replaceState(null, "", "#/group");
  }
  const [rows, flowers] = await Promise.all([all("orders"), all("flowers")]);
  const w = wage();
  const min = rs(Math.round(w.day));
  const list = rows.map((o) => ({ ...o, ...sums(o, w) }));
  const low = list.filter((o) => !o.ok).sort((a, b) => a.pay - b.pay);
  const women = new Set(list.map((o) => o.maker.trim().toLowerCase())).size;
  const sample = rows.some((o) => o.sample);
  const kpi = (l, n) => h("div", { class: "kpi" }, h("div", { class: "l" }, l), h("div", { class: "n" }, n));
  view.append(
    h(
      "div",
      { class: "pagehead" },
      h("div", {}, h("h1", {}, t("groupTitle"), " ", sample && sampleTag()), h("p", {}, t("groupSub"))),
      h(
        "div",
        { class: "acts" },
        btn(t("addOrder"), () => form(flowers), { kind: "primary", ic: "plus" }),
        rows.length && btn(t("gExport"), () => sheet(list), { ic: "save" }),
      ),
    ),
  );
  if (!rows.length) {
    view.append(
      h(
        "div",
        { class: "card" },
        h(
          "div",
          { class: "state" },
          h("b", {}, t("gNone")),
          h("p", {}, t("gNone2")),
          btn(
            t("gSample"),
            async () => {
              await fill();
              render(true);
            },
            { ic: "users" },
          ),
        ),
      ),
    );
    return;
  }
  view.append(
    h(
      "div",
      { class: "kpis" },
      kpi(t("gWomen"), String(women)),
      kpi(t("gOrders"), String(list.length)),
      kpi(t("gOk", { min }), String(list.length - low.length)),
      kpi(t("gHours"), Math.round(list.reduce((s, o) => s + o.hours, 0)).toLocaleString("en-IN")),
    ),
    (low.length &&
      h(
        "section",
        { class: "worklist" },
        h(
          "div",
          { class: "wh" },
          h("h2", {}, t("gAskAgain")),
          h("span", { class: "aside" }, String(low.length)),
        ),
        low.map((o) =>
          h(
            "div",
            { class: "wrow" },
            h(
              "div",
              {},
              h("div", { class: "t1" }, t("gAsk1", { design: o.design, buyer: o.buyer })),
              h(
                "div",
                { class: "t2" },
                t("gAsk2", {
                  maker: o.maker,
                  pay: rs(o.pay),
                  offer: rs(o.rate, o.rate % 1 ? 2 : 0),
                  ask: rs(o.ask),
                }),
              ),
            ),
            btn(t("update"), () => form(flowers, o), { ic: "pen" }),
          ),
        ),
      )) ||
      "",
    h(
      "div",
      { class: "table" },
      h(
        "div",
        { class: "tr orders head" },
        h("span", {}, t("colName")),
        h("span", { class: "x" }, t("cMaker")),
        h("span", { class: "n x" }, t("cFlowers")),
        h("span", { class: "n x" }, t("cRate")),
        h("span", { class: "n x" }, t("colAsk")),
        h("span", {}, t("colPay")),
      ),
      list.map((o) =>
        h(
          "a",
          {
            class: "tr orders",
            href: "#/group",
            onclick: (e) => {
              e.preventDefault();
              form(flowers, o);
            },
          },
          h("span", { class: "c" }, h("b", {}, o.design), h("small", {}, o.buyer)),
          h("span", { class: "x" }, o.maker),
          h("span", { class: "n x" }, o.flowers.toLocaleString("en-IN")),
          h("span", { class: "n x" }, rs(o.rate, o.rate % 1 ? 2 : 0)),
          h("span", { class: "n x" }, rs(o.ask)),
          h(
            "span",
            { class: "row", style: "gap:8px" },
            h("span", { class: "num" }, rs(o.pay)),
            h("span", { class: "status " + (o.ok ? "ok" : "bad") }, t(o.ok ? "okPay" : "lowPay", { min })),
          ),
        ),
      ),
    ),
    (sample &&
      h(
        "p",
        {},
        btn(
          t("gClear"),
          async () => {
            for (const o of rows) if (o.sample) await del("orders", o.id);
            render(true);
          },
          { kind: "link" },
        ),
      )) ||
      "",
  );
}
async function form(flowers, o = {}) {
  const box = (k, mode = "text") =>
    h("input", {
      type: "text",
      inputmode: mode,
      autocomplete: "off",
      maxlength: 60,
      value: String(o[k] ?? ""),
    });
  const i = {
    design: box("design"),
    buyer: box("buyer"),
    maker: box("maker"),
    count: box("count", "numeric"),
    perMin: box("perMin", "decimal"),
    flowers: box("flowers", "numeric"),
    rate: box("rate", "decimal"),
  };
  const from =
    flowers.length &&
    h(
      "select",
      {
        onchange: (e) => {
          const f = flowers.find((q) => q.id === e.target.value);
          if (!f) return;
          i.design.value = f.name;
          i.count.value = f.count;
          i.perMin.value = one(f.speed.perMin);
          if (f.many) i.flowers.value = f.many;
          if (f.offer) i.rate.value = f.offer;
        },
      },
      h("option", { value: "" }, t("oNone")),
      flowers.map((f) => h("option", { value: f.id }, `${f.name}, ${t("stitches", { n: f.count })}`)),
    );
  const num = (k) => digits(i[k].value);
  const read = () => ({
    design: i.design.value.trim(),
    buyer: i.buyer.value.trim(),
    maker: i.maker.value.trim(),
    count: Math.round(num("count")),
    perMin: num("perMin"),
    flowers: Math.round(num("flowers")),
    rate: num("rate"),
  });
  const kill =
    o.id &&
    btn(
      t("del"),
      async () => {
        document.querySelector(".scrim")?.remove();
        if (
          await dialog({
            title: t("delOrder"),
            body: h("p", {}, t("delOrder2")),
            ok: t("del"),
            kind: "danger",
          })
        ) {
          await del("orders", o.id);
          render(true);
        }
      },
      { kind: "link" },
    );
  const v = await dialog({
    title: o.id ? o.design : t("addOrder"),
    body: [
      !o.id && from && field(t("oPickFlower"), from),
      h(
        "div",
        { class: "pairs" },
        field(t("oDesign"), i.design),
        field(t("cBuyer"), i.buyer),
        field(t("cMaker"), i.maker),
        field(t("oStitches"), i.count),
        field(t("oSpeed"), i.perMin),
        field(t("oFlowers"), i.flowers),
        field(t("oRate"), i.rate),
      ),
      kill,
    ],
    ok: t("save"),
    check: () => {
      const q = read();
      return q.design && q.buyer && q.maker && q.count > 0 && q.perMin > 0 && q.flowers > 0 && q.rate > 0
        ? null
        : t("oBad");
    },
    value: read,
  });
  if (v) {
    await put("orders", { id: o.id || id(), at: o.at || new Date().toISOString(), sample: o.sample, ...v });
    toast(t("saved"));
    render(true);
  }
}
// opens in Excel and Google Sheets. A leading = + - @ in a typed name is made harmless.
function sheet(list) {
  const cell = (v) => {
    let s = String(v ?? "");
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const head = [
    t("oDesign"),
    t("cBuyer"),
    t("cMaker"),
    t("oStitches"),
    t("oSpeed"),
    t("oFlowers"),
    t("cRate"),
    t("askLeast"),
    t("colPay"),
    t("gHours"),
    t("sample"),
  ];
  save(
    new Blob(
      [
        "\ufeff" +
          [
            head,
            ...list.map((o) => [
              o.design,
              o.buyer,
              o.maker,
              o.count,
              o.perMin,
              o.flowers,
              o.rate,
              o.ask,
              o.pay,
              Math.round(o.hours * 10) / 10,
              o.sample ? t("yes") : "",
            ]),
          ]
            .map((r) => r.map(cell).join(","))
            .join("\r\n"),
      ],
      { type: "text/csv" },
    ),
    "sooi-orders.csv",
  );
}
