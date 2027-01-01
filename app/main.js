// The frame around every screen: sidebar on a wide screen, top bar and tabs on a phone, and the addresses
// (#/work and so on).
import { h, $, icon, LOGO, btn } from "../shared/ui.js";
import { t, setLang, getLang } from "../shared/words.js";
import { settings } from "../shared/store.js";
import { talk, leave, arrive } from "./aloud.js";

const PAGES = {
  "": () => import("./home.js"),
  measure: () => import("./measure.js"),
  work: () => import("./work.js"),
  speed: () => import("./speed.js"),
  group: () => import("./group.js"),
  paper: () => import("./papers.js"),
  test: () => import("./test.js"),
  how: () => import("./how.js"),
  settings: () => import("./settings.js"),
  more: () => import("./more.js"),
  tour: () => import("./tour.js"),
};
const MENU = [
  [
    "navWork",
    [
      ["", "home", "home"],
      ["work", "list", "work"],
      ["speed", "clock", "speed"],
    ],
  ],
  ["navGroup", [["group", "users", "group"]]],
  [
    "navMore",
    [
      ["test", "target", "test"],
      ["how", "help", "how"],
      ["settings", "gear", "settings"],
    ],
  ],
];
const TABS = [
  ["", "home", "home"],
  ["measure", "camera", "measure"],
  ["work", "list", "work"],
  ["more", "menu", "more"],
];
const parts = () => location.hash.replace(/^#\/?/, "").split("?")[0].split("/").map(decodeURIComponent);
export const go = (to) => {
  if (location.hash === "#/" + to) render();
  else location.hash = "#/" + to;
};

const langs = (cls = "") =>
  h(
    "div",
    { class: "seg " + cls, role: "group", "aria-label": t("setLangLabel") },
    [
      ["en", "English"],
      ["hi", "हिन्दी"],
    ].map(([k, name]) =>
      h(
        "button",
        {
          type: "button",
          lang: k,
          "aria-pressed": String(getLang() === k),
          onclick: () => {
            if (getLang() === k) return;
            settings({ lang: k });
            setLang(k);
            frame();
            render(true);
          },
        },
        name,
      ),
    ),
  );
const brand = () =>
  h("a", {
    class: "brand",
    href: "#/",
    "aria-label": "Sooi",
    html: LOGO + '<b>Sooi</b><span lang="hi">सुई</span>',
  });
function frame() {
  const link = ([to, ic, word]) => h("a", { href: "#/" + to, "data-to": to }, icon(ic), t(word));
  const net = h("div", { class: "net", role: "status" }, h("i"), h("span"));
  const online = () => {
    net.classList.toggle("off", !navigator.onLine);
    net.lastChild.textContent = t(navigator.onLine ? "offlineOk" : "offlineNow");
  };
  online();
  frame.net = online;
  $("#app").replaceChildren(
    h(
      "div",
      { class: "shell" },
      h(
        "aside",
        { class: "side" },
        h("div", { class: "brandrow" }, brand(), talk()),
        btn(t("measureFlower"), null, { kind: "primary", ic: "camera", href: "#/measure" }),
        h(
          "nav",
          { class: "nav", "aria-label": t("menu") },
          MENU.map(([g, items]) => [h("div", { class: "grp" }, t(g)), items.map(link)]),
        ),
        h("div", { class: "sidefoot" }, langs("sm"), net),
      ),
      h("header", { class: "topbar" }, brand(), h("div", { class: "right" }, talk(), langs("sm"))),
      h("main", { class: "main", id: "main" }),
      h("nav", { class: "tabs", "aria-label": t("menu") }, TABS.map(link)),
    ),
  );
}
addEventListener("online", () => frame.net?.());
addEventListener("offline", () => frame.net?.());
// a photo dropped beside the right place must not make the browser leave the app
for (const k of ["dragover", "drop"])
  addEventListener(k, (e) => {
    if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
  });

let turn = 0;
let end = null;
export async function render(stay = false) {
  const mine = ++turn;
  const p = parts();
  const page = PAGES[p[0]] ? p[0] : "";
  const top = p[0] === "paper" ? "work" : page;
  const view = h("div", { class: "container", tabindex: -1 });
  leave();
  await end?.();
  end = null;
  if (mine !== turn) return;
  document.body.classList.toggle("flow", page === "measure");
  const tab = TABS.some(([to]) => to === top) ? top : "more";
  document.querySelectorAll("[data-to]").forEach((a) => {
    const on = a.closest(".tabs") ? a.dataset.to === tab : a.dataset.to === top;
    on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  });
  try {
    const m = await PAGES[page]();
    if (mine !== turn) return;
    const off = await m.default(view, p.slice(1));
    if (mine !== turn) return off?.();
    end = off || null;
  } catch (e) {
    if (mine !== turn) return;
    console.error(e);
    view.replaceChildren(
      h(
        "div",
        { class: "state" },
        h("b", {}, t("broke")),
        btn(t("tryAgain"), () => location.reload(), { kind: "primary" }),
      ),
    );
  }
  if (sessionStorage.getItem("sooi-tour") != null) {
    const { card } = await import("./tour.js");
    if (mine !== turn) return;
    view.prepend(card());
  }
  $("#main").replaceChildren(view);
  const h1 = $("h1", view);
  const name = (h1?.firstChild?.textContent || "").trim();
  document.title = (name ? name + " · " : "") + "Sooi";
  if (!stay) {
    scrollTo(0, 0);
    view.focus({ preventScroll: true });
  }
  view.dispatchEvent(new Event("shown"));
  arrive(view);
}

// the counter starts while the screen is still loading
const early =
  ["tour", "measure"].includes(parts()[0]) &&
  import("../engine/counter.js").then((m) => m.warm()).catch(() => {});
setLang(settings().lang);
frame();
addEventListener("hashchange", () => render());
render();
if ("serviceWorker" in navigator) {
  const sw = navigator.serviceWorker;
  // for working on the code: throw the offline copy away, so every file comes from the server
  if (new URLSearchParams(location.search).has("nosw"))
    Promise.all([sw.getRegistration(), caches.keys()]).then(async ([r, kept]) => {
      await r?.unregister();
      for (const k of kept) if (k.startsWith("sooi-")) await caches.delete(k);
      if (r) location.reload();
    });
  else {
    // after the first count has what it needs, so that the two don't share the line
    Promise.resolve(early)
      .then(() => sw.register("sw.js"))
      .catch((e) => console.warn("offline copy not made:", e.message));
    // On a plain web host the first visit counts on one processor core. Once the phone has its own copy the
    // app starts again from it, which gives it four; only once, and only while nothing has been started.
    if (!sw.controller && !crossOriginIsolated)
      sw.addEventListener(
        "controllerchange",
        () => {
          if (!parts()[0] && !$("dialog[open]") && !sessionStorage.getItem("sooi-again")) {
            sessionStorage.setItem("sooi-again", "1");
            location.reload();
          }
        },
        { once: true },
      );
  }
}
