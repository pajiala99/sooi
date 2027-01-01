// Her own speed, in stitches a minute: from one minute of video, by tapping along, or typed in. Used on its
// own page and inside the measuring steps.
import { h, icon, btn, field, toast, sampleTag } from "../shared/ui.js";
import { t, day } from "../shared/words.js";
import { all, put, id } from "../shared/store.js";
import { one } from "../shared/price.js";
import { how } from "./common.js";
import { render } from "./main.js";
import { agreed, digits } from "./measure.js";
import { tell, stop as full } from "./aloud.js";
const OLD = 30 * 864e5;

// a minute of sewing, drawn by model/sewing.py
const drawn = () => new URL("../samples/sewing.mp4", import.meta.url).href;
export async function speedPicker(host, { ok, sample = false, start = false }) {
  const last = (await all("speeds"))[0];
  let end = null;
  const swap = (...k) => {
    end?.();
    end = null;
    host.replaceChildren(...k);
  };
  const save = async (s) => {
    const v = { id: id(), at: new Date().toISOString(), ...s };
    await put("speeds", v);
    ok(v);
  };
  // Shows what was measured, and lets her keep it or do it again.
  const result = (s, note, again) => {
    tell(() => full(note) + " " + t("sayKeep", { r: one(s.perMin) }));
    swap(
      h(
        "section",
        { class: "card" },
        h(
          "div",
          { class: "card-b" },
          h("div", { class: "bigfig" }, one(s.perMin), " ", h("small", {}, t("perMinShort"))),
          h("p", { class: "muted" }, note),
          h(
            "div",
            { class: "row", style: "margin-top:18px" },
            btn(t("keepSpeed"), () => save(s), { kind: "primary", ic: "check" }),
            btn(t("again"), again),
          ),
        ),
      ),
    );
  };

  function main() {
    const pick = (cam) =>
      h("input", {
        type: "file",
        accept: "video/*",
        capture: cam ? "environment" : null,
        hidden: true,
        onchange: (e) => {
          const file = e.target.files[0];
          e.target.value = "";
          if (file) video(file);
        },
      });
    const cam = pick(true);
    const gal = pick(false);
    const touch = matchMedia("(pointer: coarse)").matches;
    const open = async (i) => {
      if (await agreed()) i.click();
    };
    const num = h("input", { type: "text", inputmode: "decimal", autocomplete: "off" });
    const bad = h("p", { class: "note bad", hidden: true, role: "alert" });
    const typed = () => {
      const v = digits(num.value);
      if (!(v >= 0.5 && v <= 60)) {
        bad.textContent = t("speedBad");
        bad.hidden = false;
        return num.focus();
      }
      save({ perMin: v, how: "typed" });
    };
    const stale = last && Date.now() - Date.parse(last.at) > OLD;
    tell(() =>
      [
        last ? t("sayYours", { r: one(last.perMin) }) : t("speedTitle"),
        last && stale && t("oldSpeed"),
        last && ok.page && t("sayAgain"),
        t(last && !ok.page && !stale ? "sayUse" : "saySpeed"),
      ]
        .filter(Boolean)
        .join(" "),
    );
    swap(
      ...[
        last &&
          h(
            "section",
            { class: "card" },
            h(
              "div",
              { class: "card-b" },
              h("p", { class: "small muted" }, t("measuredOn", { d: day(last.at), how: how(last.how) })),
              h(
                "div",
                { class: "bigfig", style: "margin-top:4px" },
                one(last.perMin),
                " ",
                h("small", {}, t("perMinShort")),
              ),
              stale && h("p", { class: "note", style: "margin:10px 0" }, t("oldSpeed")),
              ok.page
                ? null
                : btn(t("useSpeed"), () => ok(last), { kind: stale ? "" : "primary", ic: "check" }),
            ),
          ),
        last && !ok.page && h("h2", { class: "sub" }, t("other")),
        h(
          "section",
          { class: "card ways" },
          h(
            "div",
            { class: "way" },
            icon("video", "l"),
            h(
              "div",
              {},
              h("h3", {}, t("video1")),
              h("p", {}, t("video2")),
              h(
                "div",
                { class: "row" },
                touch && btn(t("takeVideo"), () => open(cam), { kind: last ? "" : "primary", ic: "video" }),
                btn(t("pickVideo"), () => open(gal), { kind: !last && !touch ? "primary" : "", ic: "image" }),
                btn(t("sampleVideo"), () => video(drawn()), { kind: "link" }),
                cam,
                gal,
              ),
            ),
          ),
          h(
            "div",
            { class: "way" },
            icon("hand", "l"),
            h(
              "div",
              {},
              h("h3", {}, t("tap1")),
              h("p", {}, t("tap2")),
              h("div", { class: "row" }, btn(t("startTap"), tapping, { ic: "clock" })),
            ),
          ),
          h(
            "form",
            {
              class: "way",
              onsubmit: (e) => {
                e.preventDefault();
                typed();
              },
            },
            icon("keys", "l"),
            h(
              "div",
              {},
              h("h3", {}, t("type1")),
              h("div", { class: "row typed" }, field(t("type2"), num), btn(t("save"), typed)),
              bad,
            ),
          ),
        ),
        sample &&
          h(
            "p",
            {},
            btn(t("sampleSpeed"), () => ok({ perMin: 5, how: "sample", at: new Date().toISOString() }), {
              kind: "link",
            }),
            " ",
            sampleTag(),
          ),
      ].filter(Boolean),
    );
  }
  async function video(src) {
    const m = await import("./video.js");
    swap();
    end = m.default(host, src, {
      back: main,
      taps: tapping,
      save: (s) => (s.how === "sample" ? ok({ at: new Date().toISOString(), ...s }) : save(s)),
    });
  }
  function tapping() {
    let n = 0;
    const T = 60;
    const t0 = performance.now();
    const fig = h("span", {}, "0");
    const left = h("p", { class: "muted", style: "margin:14px 0 8px" });
    const bar = h("i", { style: "width:0" });
    const over = (s) => {
      clearInterval(tick);
      navigator.vibrate?.(120);
      if (s < 20 || n < 1) {
        toast(t("tooShort"));
        return main();
      }
      result(
        { perMin: Math.round((n / s) * 600) / 10, how: "taps", count: n, seconds: Math.round(s) },
        t("tapped", { n, s: Math.round(s) }),
        tapping,
      );
    };
    const stop = btn(t("stopEarly"), () => over((performance.now() - t0) / 1000));
    tell(() => t("sayTap"));
    const tick = setInterval(() => {
      const s = (performance.now() - t0) / 1000;
      if (s >= T) return over(T);
      left.textContent = t("left", { n: Math.ceil(T - s) });
      bar.style.width = (s / T) * 100 + "%";
    }, 200);
    const hit = (e) => {
      e.preventDefault();
      n++;
      fig.textContent = n;
      navigator.vibrate?.(8);
    };
    const beat = h(
      "button",
      {
        type: "button",
        class: "beat",
        onpointerdown: hit,
        onkeydown: (e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) hit(e);
        },
      },
      h("span", {}, fig, h("small", {}, t("tapNow"))),
    );
    swap(
      beat,
      left,
      h("div", { class: "bar" }, bar),
      h("div", { class: "row", style: "margin-top:16px" }, stop),
    );
    end = () => clearInterval(tick);
    beat.focus();
  }
  main();
  if (start) video(drawn());
  return () => end?.();
}

export default async function (view, [what]) {
  // #/speed/sample starts the drawn video at once
  const start = what === "sample";
  if (start) history.replaceState(null, "", "#/speed");
  view.classList.add("narrow");
  const host = h("div");
  const past = (await all("speeds")).slice(1, 9);
  const ok = (s) => {
    toast(t(s.how === "sample" ? "sampleNotKept" : "saved"));
    render();
  };
  ok.page = true;
  view.append(
    h("div", { class: "pagehead" }, h("div", {}, h("h1", {}, t("spTitle")), h("p", {}, t("spSub")))),
    host,
  );
  if (past.length)
    view.append(
      h(
        "div",
        { class: "table" },
        h("div", { class: "card-h" }, h("h2", {}, t("spPast"))),
        past.map((s) =>
          h(
            "div",
            { class: "tr", style: "grid-template-columns:1fr auto" },
            h("span", {}, day(s.at), h("small", { class: "faint" }, " " + how(s.how))),
            h("b", { class: "num" }, t("perMin", { n: one(s.perMin) })),
          ),
        ),
      ),
    );
  return speedPicker(host, { ok, start });
}
