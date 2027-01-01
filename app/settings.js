// Language, her name for the papers, the wage used in the sums, and her data.
import { h, btn, dialog, field, toast, save } from "../shared/ui.js";
import { t, setLang, getLang } from "../shared/words.js";
import { all, get, settings, wipe } from "../shared/store.js";
import { WAGE, rs } from "../shared/price.js";
import { VERSION } from "../engine/counter.js";
import { digits } from "./measure.js";
import { go } from "./main.js";
export default async function (view) {
  view.classList.add("narrow");
  const s = settings();
  const taught = (await all("flowers")).filter((f) => f.teach);
  const kept = () => toast(t("saved"));
  const name = h("input", {
    type: "text",
    maxlength: 60,
    autocomplete: "name",
    value: s.name,
    onchange: () => {
      settings({ name: name.value.trim() });
      kept();
    },
  });
  const place = h("input", {
    type: "text",
    maxlength: 60,
    autocomplete: "address-level2",
    value: s.place,
    onchange: () => {
      settings({ place: place.value.trim() });
      kept();
    },
  });
  const pay = h("input", {
    type: "text",
    inputmode: "decimal",
    autocomplete: "off",
    value: String(s.wageDay ?? WAGE.day),
    onchange: () => {
      const v = digits(pay.value);
      const ok = v >= 50 && v <= 10000;
      settings({ wageDay: ok && v !== WAGE.day ? v : null });
      pay.value = String(ok ? v : WAGE.day);
      kept();
    },
  });
  const teach = h("input", {
    type: "checkbox",
    checked: s.teach,
    onchange: () => {
      settings({ teach: teach.checked });
      kept();
    },
  });
  const card = (title, ...k) =>
    h(
      "section",
      { class: "card" },
      h("div", { class: "card-h" }, h("h2", {}, title)),
      h("div", { class: "card-b" }, k),
    );
  async function hand() {
    const out = [];
    for (const f of taught) {
      const p = await get("photos", f.id);
      const url = await new Promise((yes) => {
        const r = new FileReader();
        r.onload = () => yes(r.result);
        r.readAsDataURL(p.blob);
      });
      out.push({
        id: f.id,
        at: f.at,
        version: VERSION,
        counted: f.ai,
        corrected: f.count,
        box: f.box,
        marks: f.marks,
        photo: url,
      });
    }
    save(
      new Blob([JSON.stringify({ app: "sooi", kind: "corrected counts", items: out })], {
        type: "application/json",
      }),
      "sooi-corrections.json",
    );
  }
  view.append(
    h("div", { class: "pagehead" }, h("div", {}, h("h1", {}, t("settings")))),
    card(t("setAbout"), field(t("setName"), name), field(t("setPlace"), place)),
    card(t("setWageH"), field(t("setWage"), pay, t("setWage2"))),
    card(
      t("setTeach"),
      h("label", { class: "check" }, teach, h("span", {}, t("setTeachOn"))),
      h("p", { class: "small muted", style: "margin:10px 0 0" }, t("setTeach2", { n: taught.length })),
      taught.length &&
        h("div", { class: "row", style: "margin-top:14px" }, btn(t("setTeachSave"), hand, { ic: "save" })),
    ),
    card(
      t("setData"),
      h("p", { class: "muted" }, t("consent1")),
      h(
        "div",
        { class: "row", style: "margin-top:14px" },
        btn(
          t("setWipe"),
          async () => {
            if (
              await dialog({
                title: t("setWipe") + "?",
                body: h("p", {}, t("setWipe2")),
                ok: t("setWipe"),
                kind: "danger",
              })
            ) {
              const l = getLang();
              await wipe();
              settings({ lang: l });
              toast(t("wiped"));
              go("");
            }
          },
          { kind: "danger", ic: "trash" },
        ),
      ),
    ),
    h("p", { class: "small faint" }, "Sooi " + VERSION),
  );
}
