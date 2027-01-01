// Small things several screens need: her wage setting, what an offer pays a day, and the table of flowers.
import { h, btn, toast, sampleTag } from "../shared/ui.js";
import { t, getLang } from "../shared/words.js";
import { settings } from "../shared/store.js";
import { WAGE, paysADay, fair, rs, clock } from "../shared/price.js";

export const wage = () => {
  const d = settings().wageDay;
  return d ? { ...WAGE, place: "", day: d, hour: Math.round((d / 8) * 100) / 100, own: true } : WAGE;
};
export const dayPay = (f) => (f.offer == null ? null : paysADay(f.offer, f.minutes));
export const low = (f) => f.offer != null && f.status !== "paid" && !fair(dayPay(f), wage());
// whose photo it is, or that it is a drawing
export const credit = (c) => (!c ? null : c.drawn ? t("drawnPic") : t("sampleBy", { by: c.by }));
export const time = (m) => clock(m, getLang());
export const how = (k) =>
  t({ video: "byVideo", taps: "byTaps", typed: "byHand", sample: "bySample" }[k] || "byHand");
// hands the app's address to another woman, with the phone's own list of apps to send it with
async function pass() {
  const url = location.href.split(/[?#]/)[0];
  const text = t("passText");
  if (navigator.share)
    try {
      return await navigator.share({ title: "Sooi", text, url });
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  try {
    await navigator.clipboard.writeText(text + " " + url);
    toast(t("passCopied"));
  } catch {
    toast(url);
  }
}
export const passOn = () =>
  h("p", { class: "row", style: "margin-top:18px" }, btn(t("pass"), pass, { ic: "share" }));
export function state(f) {
  const min = rs(Math.round(wage().day));
  if (f.offer == null) return h("span", { class: "status" }, t("noOffer"));
  return fair(dayPay(f), wage())
    ? h("span", { class: "status ok" }, t("okPay", { min }))
    : h("span", { class: "status bad" }, t("lowPay", { min }));
}
export function table(list, short = false) {
  const cls = "tr flowers" + (short ? " short" : "");
  return [
    h(
      "div",
      { class: cls + " head" },
      h("span", { class: "c" }, t("colName")),
      h("span", { class: "n x" }, t("colStitch")),
      !short && h("span", { class: "n x" }, t("colTime")),
      h("span", { class: "n" }, t("colAsk")),
      !short && h("span", { class: "n x" }, t("colOffer")),
      h("span", { class: "x" }, t("colPay")),
    ),
    ...list.map((f) =>
      h(
        "a",
        { class: cls, href: "#/work/" + f.id },
        h(
          "span",
          { class: "c withpic" },
          h("img", { class: "thumb", src: f.thumb, alt: "" }),
          h(
            "span",
            {},
            h("b", {}, f.name, " ", f.sample && sampleTag()),
            h("small", {}, t("stitches", { n: f.count })),
          ),
        ),
        h("span", { class: "n x" }, String(f.count)),
        !short && h("span", { class: "n x" }, time(f.minutes)),
        h("span", { class: "n" }, h("b", {}, rs(f.ask))),
        !short && h("span", { class: "n x" }, f.offer == null ? "" : rs(f.offer)),
        h(
          "span",
          { class: "x" },
          f.offer != null && !short
            ? h(
                "span",
                { class: "row", style: "gap:8px" },
                h("span", { class: "num" }, rs(dayPay(f))),
                state(f),
              )
            : state(f),
        ),
      ),
    ),
  ];
}
