// Small building blocks: elements, icons, dialogs and messages.
import { t } from "./words.js";
export function h(tag, a = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v;
    else if (k in e && typeof v !== "string" && k !== "style") e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  add(e, kids);
  return e;
}
export function add(e, kids) {
  for (const k of [kids].flat(9))
    if (k !== false && k != null && k !== 0 && k !== "") e.append(k.nodeType ? k : String(k));
  return e;
}
export const $ = (s, r = document) => r.querySelector(s);

// 24 x 24 line icons
const I = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  camera:
    "M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  image:
    "M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 20",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  list: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  users:
    "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-6A3.5 3.5 0 0 0 3 18.500V20M9.500 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM21 20v-1.500a3.500 3.500 0 0 0-2.600-3.400M15.500 4.700a3.500 3.500 0 0 1 0 6.600",
  check: "M20 6 9 17l-5-5",
  x: "M18 6 6 18M6 6l12 12",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  undo: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
  zoomIn: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4M11 8v6M8 11h6",
  zoomOut: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4M8 11h6",
  sound: "M11 5 6 9H3v6h3l5 4zM15.500 8.500a5 5 0 0 1 0 7M18.500 5.500a9 9 0 0 1 0 13",
  stop: "M7 7h10v10H7z",
  share: "M12 15V3M8 7l4-4 4 4M5 13v7h14v-7",
  print: "M7 9V3h10v6M7 18H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3M7 14h10v7H7z",
  tag: "M20 12.500 12.500 20a1.500 1.500 0 0 1-2.100 0L3 12.600V3h9.600L20 10.400a1.500 1.500 0 0 1 0 2.100zM7.500 7.500h.01",
  file: "M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6",
  gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z",
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.500 9.500a2.500 2.500 0 1 1 3.600 2.200c-.8.4-1.100.9-1.100 1.800M12 16.800h.01",
  right: "M9 6l6 6-6 6",
  left: "M15 6l-6 6 6 6",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  pen: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
  video: "M4 6h11a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM16 10.500 21 7v10l-5-3.500",
  hand: "M8 12V5.500a1.500 1.500 0 0 1 3 0V11M11 10.500V4.500a1.500 1.500 0 0 1 3 0V11M14 11V6.500a1.500 1.500 0 0 1 3 0V14a7 7 0 0 1-7 7c-3 0-4.500-1.500-6-4.500L2.600 13.500a1.500 1.500 0 0 1 2.600-1.400L8 15",
  flat: "M3 8l9-4 9 4-9 4zM3 12.500l9 4 9-4M3 16.500l9 4 9-4",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400",
  frame:
    "M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4M12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z",
  save: "M12 4v11M8 11l4 4 4-4M5 19h14",
  warn: "M12 4 2.500 20h19zM12 10v4M12 17h.01",
  menu: "M4 7h16M4 12h16M4 17h16",
  wait: "M12 3a9 9 0 1 0 9 9",
  flip: "M4 8h13l-3-3M20 16H7l3 3",
  flag: "M5 21V4M5 4h13l-3 4.500 3 4.500H5",
  keys: "M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM7 10h.01M11 10h.01M15 10h.01M8 14h8",
};
export function icon(name, cls = "") {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("class", "ico " + cls);
  s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(s.namespaceURI, "path");
  p.setAttribute("d", I[name] || I.help);
  s.append(p);
  return s;
}
// the mark: a dial whose hand is a needle, with gold thread
export const LOGO =
  '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27.500" fill="none" stroke="#4B1526" stroke-width="3.600"/><path d="M32 8v5M32 51v5M8 32h5M51 32h5" stroke="#4B1526" stroke-width="2.400"/><path d="M20 11.200l1.200 2.100M44 11.200l-1.200 2.100M11.200 20l2.100 1.200M52.800 20l-2.100 1.200M11.200 44l2.100-1.200M20 52.800l1.200-2.100M44 52.800l-1.200-2.100" stroke="#4B1526" stroke-width="2"/><path d="M50.300 48.100C44 47.700 33 49 26.500 45.500c-5-2.800-5.600-6-2.300-6.200" fill="none" stroke="#DB9A2E" stroke-width="2.600" stroke-linecap="round"/><path d="M45.200 15.200 27.600 41.600l-2.900 1.600-2.200-1.500.4-3.300L39 24z" fill="#4B1526"/><path d="M27.300 37.600l-2 2.900" stroke="#E9B357" stroke-width="1.800"/></svg>';
export const btn = (text, on, { kind = "", ic, ...a } = {}) =>
  h(
    a.href ? "a" : "button",
    { class: ("btn " + kind).trim(), type: a.href ? null : "button", onclick: on, ...a },
    ic && icon(ic),
    text,
  );

export function toast(text) {
  let e = $(".toast");
  if (!e) {
    e = h("div", { class: "toast", role: "status" });
    document.body.append(e);
  }
  e.textContent = text;
  requestAnimationFrame(() => e.classList.add("on"));
  clearTimeout(e.off);
  e.off = setTimeout(() => e.classList.remove("on"), 2600);
}

// A dialog that gives back a promise: true or what `value()` returns when agreed, null when closed.
export function dialog({ title, body, ok, no = t("cancel"), kind = "primary", value, check }) {
  return new Promise((yes) => {
    const was = document.activeElement;
    const end = (v) => {
      document.removeEventListener("keydown", key, true);
      box.remove();
      was?.focus?.();
      yes(v);
    };
    const go = () => {
      const bad = check?.();
      if (bad) {
        err.textContent = bad;
        err.hidden = false;
        return;
      }
      end(value ? value() : true);
    };
    const err = h("p", { class: "note bad", hidden: true, role: "alert" });
    const yesB = ok && btn(ok, go, { kind });
    const box = h(
      "div",
      { class: "scrim", onclick: (e) => e.target === box && end(null) },
      h(
        "form",
        {
          class: "sheet",
          role: "dialog",
          "aria-modal": "true",
          "aria-label": title,
          onsubmit: (e) => {
            e.preventDefault();
            go();
          },
        },
        h("h2", {}, title),
        body,
        err,
        h("div", { class: "acts" }, yesB, no && btn(no, () => end(null))),
      ),
    );
    const key = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        end(null);
      }
      if (e.key === "Tab") {
        const f = [...box.querySelectorAll("button,input,select,textarea,a[href]")].filter(
          (q) => !q.disabled && q.offsetParent,
        );
        if (!f.length) return;
        const a = f[0];
        const z = f.at(-1);
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          z.focus();
        } else if (!e.shiftKey && document.activeElement === z) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    document.addEventListener("keydown", key, true);
    document.body.append(box);
    (
      box.querySelector("input:not([type=checkbox]),select,textarea") ||
      yesB ||
      box.querySelector("button")
    ).focus();
  });
}
export const field = (label, input, small) =>
  h("label", { class: "f" }, label, input, small && h("small", {}, small));
export const save = (blob, name) => {
  const u = URL.createObjectURL(blob);
  const a = h("a", { href: u, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
};
export const sampleTag = () => h("span", { class: "sample" }, t("sample"));
