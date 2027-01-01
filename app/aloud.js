// Sooi reads every step aloud, for women who can't read it. One button stands next to the logo on every screen.
// A tap reads this step, and from then on each step is read when it opens. A tap while Sooi speaks makes it
// quiet again. The button that goes on is always the black one, so that is what the voice calls it.
import { h, icon, toast } from "../shared/ui.js";
import { t, getLang } from "../shared/words.js";
import { settings } from "../shared/store.js";
import { say, hush, wake } from "../shared/say.js";

// what there is to say on this screen: () => text
let words = null;
// while the tour is on, its card speaks and the screen under it does not
let card = null;
// nothing is read before the screen is there
let there = false;
// a text was given to the voice and has not ended yet
let busy = false;
// and it can be heard
let heard = false;
let turn = 0;

export const on = () => !!settings().aloud;
const look = (b) => {
  b.setAttribute("aria-pressed", String(on()));
  b.classList.toggle("now", heard);
  return b;
};
const show = () => document.querySelectorAll(".talk").forEach(look);

// Reads this text. Gives back "done", "none" (no voice for this language) or "stopped".
export async function read(text) {
  if (!text) return "done";
  const mine = ++turn;
  busy = true;
  heard = false;
  show();
  const how = await say(text, getLang(), () => {
    if (mine !== turn) return;
    heard = true;
    show();
  });
  if (mine !== turn) return "stopped";
  busy = heard = false;
  show();
  return how;
}
export function quiet() {
  turn++;
  busy = heard = false;
  hush();
  show();
}
// The button. own: what it reads, if it stands in a dialog and not in the frame
export const talk = (own) =>
  look(
    h(
      "button",
      {
        type: "button",
        class: "talk",
        "aria-label": t("aloud"),
        title: t("aloud"),
        onclick: async () => {
          if (heard) {
            settings({ aloud: false });
            return quiet();
          }
          settings({ aloud: true });
          if ((await read((own || card || words)?.() || "")) === "none") toast(t("noVoice"));
        },
      },
      icon("sound"),
    ),
  );

// A screen says what it would read, and says it again when that has changed, for example when a count came in.
// now = false: only when she asks for it
export function tell(fn, now = true) {
  words = fn;
  if (now && there && on() && !card) read(fn());
}
export const guide = (fn) => (card = fn);
// main.js: a screen goes, and the next one is there
export function leave() {
  quiet();
  words = card = null;
  there = false;
}
export function arrive(view) {
  // a screen with nothing of its own to say: its title and the line under it
  words ||= () => lines(view.querySelectorAll(".pagehead h1, .pagehead p"));
  there = true;
  if (on()) read((card || words)());
}
export const speaks = () => busy;
document.addEventListener("visibilitychange", () => document.hidden && quiet());
// when she comes back with the speaker on, her first tap lets the voice speak again
document.addEventListener("click", () => on() && wake(), { capture: true, once: true });
// with a full stop at its end, so that the voice stops there too
export const stop = (s) => (/[.।?!:]$/.test(s) ? s : s + (getLang() === "hi" ? "।" : "."));
// the words of some parts of a page
export const lines = (list) =>
  [...list]
    .map((e) => e.textContent.trim())
    .filter(Boolean)
    .map(stop)
    .join(" ");
