// The first screen: what to do next, her speed, and the last few flowers.
import { h, icon, btn } from "../shared/ui.js";
import { t, day } from "../shared/words.js";
import { all, settings } from "../shared/store.js";
import { rs, one } from "../shared/price.js";
import { wage, low, dayPay, table, how } from "./common.js";
import { tell } from "./aloud.js";

export default async function (view) {
  const [flowers, speeds] = await Promise.all([all("flowers"), all("speeds")]);
  const now = speeds[0];
  const w = wage();
  const min = rs(Math.round(w.day));
  tell(() => t("sayHome"));
  const jobs = [
    ...(now
      ? []
      : [
          h(
            "div",
            { class: "wrow" },
            h(
              "div",
              {},
              h("div", { class: "t1" }, t("todoSpeed")),
              h("div", { class: "t2" }, t("todoSpeed2")),
            ),
            btn(t("doSpeed"), null, { href: "#/speed", ic: "clock" }),
          ),
        ]),
    ...flowers
      .filter(low)
      .slice(0, 4)
      .map((f) =>
        h(
          "div",
          { class: "wrow" },
          h(
            "div",
            {},
            h("div", { class: "t1" }, t("todoLow", { name: f.name, offer: rs(f.offer) })),
            h("div", { class: "t2" }, t("todoLow2", { pay: rs(dayPay(f)), min, ask: rs(f.ask) })),
          ),
          btn(t("showProof"), null, { href: "#/paper/proof/" + f.id, ic: "image" }),
        ),
      ),
  ];
  view.append(
    h(
      "div",
      { class: "pagehead" },
      h("div", {}, h("h1", {}, t("homeTitle")), h("p", {}, t("homeSub"))),
      h(
        "div",
        { class: "acts" },
        btn(t("measureFlower"), null, { kind: "primary", ic: "camera", href: "#/measure" }),
      ),
    ),
    (!flowers.length &&
      h(
        "section",
        { class: "guide" },
        h("div", {}, h("h2", {}, t("newHere")), h("p", {}, t("newText"))),
        h(
          "div",
          { class: "paths" },
          btn(t("trySample"), null, { href: "#/measure/sample", ic: "image" }),
          btn(t("tour"), null, { href: "#/tour", ic: "flag" }),
          btn(t("howShort"), null, { href: "#/how", kind: "link" }),
        ),
      )) ||
      "",
    h(
      "section",
      { class: "worklist" },
      h(
        "div",
        { class: "wh" },
        h("h2", {}, t("todo")),
        h("span", { class: "aside" }, jobs.length ? String(jobs.length) : ""),
      ),
      jobs.length ? jobs : h("div", { class: "wrow" }, h("div", { class: "t2" }, t("todoNone"))),
    ),
    h(
      "div",
      { class: "split home" },
      h(
        "section",
        {},
        h(
          "div",
          { class: "table" },
          h(
            "div",
            { class: "card-h" },
            h("h2", {}, t("recent")),
            flowers.length > 4 && h("a", { class: "aside", href: "#/work" }, t("allWork")),
          ),
          flowers.length
            ? table(flowers.slice(0, 4), true)
            : h("div", { class: "state" }, h("b", {}, t("noWork")), h("p", {}, t("noWork2"))),
        ),
      ),
      h(
        "section",
        { class: "card" },
        h("div", { class: "card-h" }, h("h2", {}, t("yourSpeed"))),
        h(
          "div",
          { class: "card-b" },
          now
            ? [
                h("div", { class: "bigfig" }, one(now.perMin), " ", h("small", {}, t("perMinShort"))),
                h("p", { class: "small muted" }, t("measuredOn", { d: day(now.at), how: how(now.how) })),
              ]
            : h("p", { class: "muted" }, t("notMeasured")),
          h(
            "div",
            { class: "row", style: "margin-top:14px" },
            btn(t(now ? "again" : "doSpeed"), null, { href: "#/speed", ic: "clock" }),
          ),
        ),
      ),
    ),
  );
}
