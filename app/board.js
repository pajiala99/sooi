// The photo with its stitches drawn on it. Every screen that shows a photo uses this one: choosing,
// correcting, recounting, checking a video.
// One finger taps (or draws around, or moves the photo when zoomed in), two fingers zoom. Zoom buttons do the
// same for everyone else.
import { h, icon } from "../shared/ui.js";
import { t } from "../shared/words.js";
import { strokes, veil } from "./photo.js";
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function board({
  photo,
  marks = [],
  region = null,
  focus = null,
  mode = "look",
  tall = 0.56,
  label = "",
  onTap,
  onRound,
} = {}) {
  const c = h("canvas", { role: "img", "aria-label": label });
  const x = c.getContext("2d");
  const pill = h("div", { class: "pill", hidden: true });
  const wait = h("div", { class: "busy", hidden: true, role: "status" });
  const zoom = h(
    "div",
    { class: "zoom" },
    h(
      "button",
      { type: "button", "aria-label": t("zoomIn"), title: t("zoomIn"), onclick: () => zoomBy(1.6) },
      icon("plus"),
    ),
    h(
      "button",
      { type: "button", "aria-label": t("zoomOut"), title: t("zoomOut"), onclick: () => zoomBy(1 / 1.6) },
      icon("minus"),
    ),
  );
  const el = h("div", { class: "photo" }, c, pill, zoom, wait);
  let w = 0;
  let hh = 0;
  let fit = 1;
  let v = { s: 1, x: 0, y: 0 };
  let dim = null;
  let shown = Infinity;
  let order = null;
  let path = null;
  let raf = 0;
  let anim = 0;
  let dead = false;

  const later = () => {
    if (!raf && !dead)
      raf = requestAnimationFrame(() => {
        raf = 0;
        draw();
      });
  };
  const hold = (n) => {
    const s = Math.max(fit, Math.min(fit * 14, n.s));
    const pw = photo.width * s;
    const ph = photo.height * s;
    const lim = (p, size, room) => (size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, p)));
    return { s, x: lim(n.x, pw, w), y: lim(n.y, ph, hh) };
  };
  function size() {
    const W = el.clientWidth;
    if (!W || !photo) return;
    const H = Math.round(Math.max(220, Math.min(W * (photo.height / photo.width), innerHeight * tall)));
    const d = Math.min(3, devicePixelRatio || 1);
    const first = !w;
    w = W;
    hh = H;
    el.style.height = H + "px";
    c.width = Math.round(W * d);
    c.height = Math.round(H * d);
    const was = fit;
    fit = Math.min(W / photo.width, H / photo.height);
    v = first ? view(focus) : hold({ s: (v.s / was) * fit, x: v.x, y: v.y });
    draw();
  }
  function view(b) {
    if (!b) return hold({ s: fit, x: 0, y: 0 });
    const s = Math.min(w / (b.w * 1.16), hh / (b.h * 1.16));
    return hold({ s, x: w / 2 - (b.x + b.w / 2) * s, y: hh / 2 - (b.y + b.h / 2) * s });
  }
  function to(n, ms = 260) {
    cancelAnimationFrame(anim);
    n = hold(n);
    if (still() || !w) {
      v = n;
      return later();
    }
    const a = v;
    const t0 = performance.now();
    const step = (now) => {
      const u = Math.min(1, (now - t0) / ms);
      const e = 1 - (1 - u) ** 3;
      v = { s: a.s + (n.s - a.s) * e, x: a.x + (n.x - a.x) * e, y: a.y + (n.y - a.y) * e };
      later();
      if (u < 1 && !dead) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }
  const zoomBy = (k, X = w / 2, Y = hh / 2, now = false) => {
    const s = Math.max(fit, Math.min(fit * 14, v.s * k));
    const n = { s, x: X - ((X - v.x) / v.s) * s, y: Y - ((Y - v.y) / v.s) * s };
    now ? ((v = hold(n)), later()) : to(n, 180);
  };
  function shade() {
    dim = region && veil(region, 158);
  }
  function draw() {
    if (!w || dead) return;
    const d = c.width / w;
    x.setTransform(d, 0, 0, d, 0, 0);
    x.fillStyle = "#2a2622";
    x.fillRect(0, 0, w, hh);
    x.save();
    x.translate(v.x, v.y);
    x.imageSmoothingQuality = "high";
    x.drawImage(photo, 0, 0, photo.width * v.s, photo.height * v.s);
    // a stitch cut by the edge of the photo ends there
    x.save();
    x.beginPath();
    x.rect(0, 0, photo.width * v.s, photo.height * v.s);
    x.clip();
    if (dim) x.drawImage(dim, 0, 0, region.W * region.cell * v.s, region.H * region.cell * v.s);
    const list = shown === Infinity ? marks : (order || marks).slice(0, shown);
    strokes(x, list, v.s);
    x.restore();
    if (path?.length > 1) {
      x.beginPath();
      path.forEach(([a, b], i) => (i ? x.lineTo(a * v.s, b * v.s) : x.moveTo(a * v.s, b * v.s)));
      x.lineWidth = 6;
      x.strokeStyle = "rgba(20,14,12,.5)";
      x.stroke();
      x.lineWidth = 3;
      x.strokeStyle = "#FFC94D";
      x.stroke();
    }
    x.restore();
  }

  // fingers and mouse
  const down = new Map();
  let start = null;
  let moved = false;
  let pinch = null;
  const at = (e) => {
    const r = c.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const real = ([X, Y]) => [(X - v.x) / v.s, (Y - v.y) / v.s];
  c.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    cancelAnimationFrame(anim);
    c.setPointerCapture(e.pointerId);
    const p = at(e);
    down.set(e.pointerId, p);
    if (down.size === 1) {
      start = { p, v: { ...v }, t: performance.now() };
      moved = false;
      path = null;
    } else if (down.size === 2) {
      const [a, b] = [...down.values()];
      pinch = {
        d: Math.hypot(a[0] - b[0], a[1] - b[1]),
        m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
        v: { ...v },
      };
      path = null;
      moved = true;
      later();
    }
  });
  c.addEventListener("pointermove", (e) => {
    if (!down.has(e.pointerId)) return;
    const p = at(e);
    down.set(e.pointerId, p);
    if (pinch && down.size >= 2) {
      const [a, b] = [...down.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const s = Math.max(fit, Math.min(fit * 14, (pinch.v.s * d) / Math.max(20, pinch.d)));
      v = hold({
        s,
        x: m[0] - ((pinch.m[0] - pinch.v.x) / pinch.v.s) * s,
        y: m[1] - ((pinch.m[1] - pinch.v.y) / pinch.v.s) * s,
      });
      return later();
    }
    if (!start) return;
    const dx = p[0] - start.p[0];
    const dy = p[1] - start.p[1];
    if (!moved && Math.hypot(dx, dy) < 8) return;
    moved = true;
    if (mode === "pick" && onRound) {
      path ||= [real(start.p)];
      path.push(real(p));
    } else v = hold({ s: start.v.s, x: start.v.x + dx, y: start.v.y + dy });
    later();
  });
  const up = (e) => {
    if (!down.delete(e.pointerId)) return;
    if (down.size) {
      if (down.size === 1) {
        pinch = null;
        start = null;
      }
      return;
    }
    const s = start;
    const q = path;
    start = pinch = path = null;
    later();
    if (e.type === "pointercancel" || !s) return;
    if (q) {
      const box = q.reduce(
        (b, [a, d]) => [Math.min(b[0], a), Math.min(b[1], d), Math.max(b[2], a), Math.max(b[3], d)],
        [1e9, 1e9, -1e9, -1e9],
      );
      if (q.length > 6 && Math.min(box[2] - box[0], box[3] - box[1]) * v.s > 24) onRound(q);
      return;
    }
    if (!moved && onTap) {
      const [a, b] = real(at(e));
      if (a >= 0 && b >= 0 && a < photo.width && b < photo.height) onTap(a, b, 1 / v.s);
    }
  };
  c.addEventListener("pointerup", up);
  c.addEventListener("pointercancel", up);
  c.addEventListener(
    "wheel",
    (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const [a, b] = at(e);
      zoomBy(Math.exp(-e.deltaY * 0.01), a, b, true);
    },
    { passive: false },
  );
  // drawn before the first frame, so there is no dark flash
  const ro = new ResizeObserver(() => requestAnimationFrame(() => dead || size()));
  ro.observe(el);
  addEventListener("resize", size);
  queueMicrotask(() => dead || w || size());

  const api = {
    el,
    set(n) {
      if ("photo" in n && n.photo !== photo) {
        photo = n.photo;
        w = 0;
      }
      if ("marks" in n) {
        marks = n.marks;
        shown = Infinity;
      }
      if ("region" in n) {
        region = n.region;
        shade();
      }
      if ("mode" in n) mode = n.mode;
      if ("focus" in n) {
        focus = n.focus;
        if (w) to(view(focus));
      }
      if (!w) size();
      later();
    },
    pill(big, small) {
      pill.hidden = big == null;
      pill.replaceChildren(String(big ?? ""), small ? h("small", {}, small) : "");
    },
    busy(text) {
      wait.hidden = !text;
      wait.replaceChildren(text ? h("div", {}, icon("wait", "spin"), text) : "");
    },
    // Draws the stitches one after another, the way a person would count them. tick(n) is called as the
    // number grows.
    async reveal(tick, ms = 900) {
      if (still() || marks.length < 2 || document.hidden) {
        shown = Infinity;
        tick?.(marks.length);
        return later();
      }
      const cx = marks.reduce((s, m) => s + m.x, 0) / marks.length;
      const cy = marks.reduce((s, m) => s + m.y, 0) / marks.length;
      const turnOf = (m) => Math.atan2(m.y - cy, m.x - cx);
      order = [...marks].sort((a, b) => turnOf(a) - turnOf(b));
      const mine = marks;
      const t0 = performance.now();
      shown = 0;
      await new Promise((done) => {
        const step = (now) => {
          if (dead || marks !== mine || shown === Infinity) return done();
          const u = Math.min(1, (now - t0) / ms);
          shown = Math.round(marks.length * u);
          tick?.(shown);
          later();
          if (u < 1) requestAnimationFrame(step);
          else {
            shown = Infinity;
            later();
            done();
          }
        };
        requestAnimationFrame(step);
        setTimeout(() => {
          if (marks === mine) {
            shown = Infinity;
            tick?.(marks.length);
            later();
          }
          done();
        }, ms + 400);
      });
    },
    // Draws a line around a part by itself, the way a finger would, and hands it over. For the tour.
    trace(line) {
      if (dead || !onRound) return;
      const all = [...line, line[0]];
      const done = () => {
        path = null;
        later();
        onRound(line);
      };
      if (still() || document.hidden) return done();
      to({ s: fit, x: 0, y: 0 });
      const t0 = performance.now();
      const ms = 1300;
      const step = (now) => {
        if (dead) return;
        const u = Math.max(0, Math.min(1, (now - t0) / ms)) * (all.length - 1);
        const i = Math.floor(u);
        const [a, b] = all[i];
        const [c2, d2] = all[Math.min(i + 1, all.length - 1)];
        path = [...all.slice(0, i + 1), [a + (c2 - a) * (u - i), b + (d2 - b) * (u - i)]];
        later();
        if (u < all.length - 1) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    },
    end() {
      dead = true;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(anim);
      ro.disconnect();
      removeEventListener("resize", size);
    },
  };
  // for tests/app.html
  el.board = {
    where: (a, b) => [v.x + a * v.s, v.y + b * v.s],
    get marks() {
      return marks;
    },
    get region() {
      return region;
    },
    get photo() {
      return photo;
    },
  };
  if (region) shade();
  return api;
}

// Which stitch did she tap? The nearest one, if it is near enough to her finger (px: how big one screen pixel
// is in the photo).
export function nearest(ms, x, y, px) {
  let best = -1;
  let d0 = 1e9;
  ms.forEach((m, i) => {
    const c = Math.cos(m.t);
    const s = Math.sin(m.t);
    const u = Math.max(-m.L / 2, Math.min(m.L / 2, (x - m.x) * c + (y - m.y) * s));
    const d = Math.hypot(x - m.x - u * c, y - m.y - u * s);
    if (d < d0) {
      d0 = d;
      best = i;
    }
  });
  return best >= 0 && d0 < Math.max(ms[best].w * 0.9, 18 * px) ? best : -1;
}
// A new stitch where she tapped, lying the way its neighbours lie.
export function like(ms, x, y) {
  const near = ms
    .filter((m) => !m.dot)
    .map((m) => [Math.hypot(m.x - x, m.y - y), m])
    .sort((a, b) => a[0] - b[0])
    .slice(0, 5)
    .map((v) => v[1]);
  if (!near.length) return null;
  const c = near.slice(0, 3).reduce((s, m) => s + Math.cos(2 * m.t), 0);
  const s = near.slice(0, 3).reduce((q, m) => q + Math.sin(2 * m.t), 0);
  const mid = (k) => near.map((m) => m[k]).sort((a, b) => a - b)[near.length >> 1];
  return { x, y, t: Math.atan2(s, c) / 2, L: mid("L"), w: mid("w"), p: 1, hand: true };
}
