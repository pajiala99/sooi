// The screen that reads a sewing video and shows which stitches are new. She can switch any line between old
// and new, or add one that was missed.
import { h, btn, toast, sampleTag } from "../shared/ui.js";
import { t } from "../shared/words.js";
import { one } from "../shared/price.js";
import { readVideo, pace } from "../engine/video.js";
import { board, nearest, like } from "./board.js";
import { tell, stop } from "./aloud.js";

export default function (host, src, { back, save, taps }) {
  let gone = false;
  let b = null;
  const sample = typeof src === "string";
  const bar = h("i", { style: "width:0" });
  const line = h("p", { class: "muted", role: "status" }, t("vReading"));
  host.replaceChildren(
    h(
      "section",
      { class: "card" },
      h(
        "div",
        { class: "card-b" },
        h("h2", { class: "mid" }, t("vReading")),
        line,
        h("div", { class: "bar", style: "margin-top:12px" }, bar),
      ),
    ),
  );
  tell(() => stop(t("vReading")));
  const sorry = (key) => {
    tell(() => t(key));
    host.replaceChildren(
      h(
        "section",
        { class: "card" },
        h(
          "div",
          { class: "card-b" },
          h("p", { class: "note bad" }, t(key)),
          h(
            "div",
            { class: "row", style: "margin-top:16px" },
            btn(t("startTap"), taps, { kind: "primary", ic: "hand" }),
            btn(t("back"), back),
          ),
        ),
      ),
    );
  };
  readVideo(
    src,
    (i, n) => {
      line.textContent = t("vFrame", { i, n });
      bar.style.width = (i / n) * 100 + "%";
    },
    () => gone,
  )
    .then((r) => {
      if (gone || !r) return;
      if (r.why)
        return sorry({ short: "vShort", moved: "vFail", unclear: "vUnclear", none: "noneText" }[r.why]);
      show(r);
    })
    .catch((e) => {
      console.error(e);
      if (!gone) sorry("badVideo");
    });
  function show(r) {
    let mode = "flip";
    let marks = r.marks;
    const undo = [];
    const s = Math.round(r.seconds);
    const len = r.length;
    const gap = () => pace(marks, r.seconds);
    const speed = () => (gap() ? Math.round(600 / gap()) / 10 : 0);
    const line = h("div", { class: "beats", "aria-hidden": "true" });
    const fig = h("div", { class: "bigfig" });
    const said = h("p", { class: "muted" });
    const tools = h("div", { class: "tools" });
    const keep = btn(
      t("keepSpeed"),
      () => {
        const n = marks.filter((m) => m.g).length;
        if (!n) return toast(t("vNone"));
        save({ perMin: speed(), how: sample ? "sample" : "video", count: n, seconds: s });
      },
      { kind: "primary", ic: "check" },
    );
    b = board({
      photo: r.photo,
      marks,
      mode,
      tall: 0.56,
      label: t("vSub"),
      onTap: (x, y, px) => {
        const i = nearest(marks, x, y, px);
        if (mode === "flip") {
          if (i < 0) return;
          const m = marks[i];
          m.g = !m.g;
          undo.push(() => (m.g = !m.g));
        } else {
          const m = {
            ...(like(marks, x, y) || { x, y, t: 0, L: 1, w: r.photo.width / 110, dot: true }),
            g: true,
          };
          marks = [...marks, m];
          undo.push(() => (marks = marks.filter((q) => q !== m)));
        }
        navigator.vibrate?.(8);
        b.set({ marks });
        paint();
      },
    });
    const paint = () => {
      const n = marks.filter((m) => m.g).length;
      b.pill(n, t("vPill"));
      fig.replaceChildren(one(speed()), " ", h("small", {}, t("perMinShort")));
      said.textContent = n ? t("vEach", { n, g: one(Math.round(gap() * 10) / 10) }) : t("vNew", { n, s });
      line.replaceChildren(
        ...marks
          .filter((m) => m.g && m.at != null)
          .map((m) => h("i", { style: `left:${(m.at / len) * 100}%` })),
        h("span", {}, "0 s"),
        h("span", {}, Math.round(len) + " s"),
      );
      tools.replaceChildren(
        h(
          "div",
          { class: "seg full", role: "group" },
          [
            ["flip", "vFlip"],
            ["add", "modeAdd"],
          ].map(([m, w]) =>
            h(
              "button",
              {
                type: "button",
                "aria-pressed": String(mode === m),
                onclick: () => {
                  mode = m;
                  b.set({ mode: m });
                  paint();
                },
              },
              t(w),
            ),
          ),
        ),
        btn(
          t("undo"),
          () => {
            undo.pop()?.();
            b.set({ marks });
            paint();
          },
          { ic: "undo", disabled: !undo.length },
        ),
      );
    };
    host.replaceChildren(
      b.el,
      tools,
      h(
        "section",
        { class: "card", style: "margin-top:16px" },
        h(
          "div",
          { class: "card-b" },
          fig,
          said,
          line,
          sample &&
            h(
              "p",
              { style: "margin-top:6px" },
              sampleTag(),
              " ",
              h("span", { class: "small muted" }, t("vDrawn")),
            ),
          h("p", { class: "note", style: "margin-top:12px" }, t(r.fresh ? "vSub" : "vNone")),
          h("div", { class: "row", style: "margin-top:16px" }, keep, btn(t("back"), back)),
        ),
      ),
    );
    paint();
    tell(() => {
      const n = marks.filter((m) => m.g).length;
      return n ? stop(t("vNew", { n, s })) + " " + t("sayKeep", { r: one(speed()) }) : t("vNone");
    });
  }
  return () => {
    gone = true;
    b?.end();
  };
}
