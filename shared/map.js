// The stitch map: every stitch as one short stroke, packed small enough to travel inside a QR code. A
// shopper's phone can draw the maker's real stitches from the tag alone, with no server and no photo, and
// compare them with the cloth in hand.
//
// 3 bytes a stitch: x and y in 512 steps of the longer side (9 bits each), angle in 64 steps of a half turn
// (6 bits). One length for all.
const B = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const b64 = (u) => {
  let s = "";
  for (let i = 0; i < u.length; i += 3) {
    const v = (u[i] << 16) | ((u[i + 1] || 0) << 8) | (u[i + 2] || 0);
    s +=
      B[v >> 18] +
      B[(v >> 12) & 63] +
      (i + 1 < u.length ? B[(v >> 6) & 63] : "") +
      (i + 2 < u.length ? B[v & 63] : "");
  }
  return s;
};
const un64 = (s) => {
  const u = [];
  const at = [...s].map((c) => B.indexOf(c));
  if (at.includes(-1)) return null;
  for (let i = 0; i < at.length; i += 4) {
    const v = (at[i] << 18) | ((at[i + 1] || 0) << 12) | ((at[i + 2] || 0) << 6) | (at[i + 3] || 0);
    u.push(v >> 16);
    if (i + 2 < at.length) u.push((v >> 8) & 255);
    if (i + 3 < at.length) u.push(v & 255);
  }
  return u;
};

// more stitches than this make a QR code too fine to scan from a small tag
export const MOST = 260;
export function pack(marks) {
  const ms = marks.slice(0, MOST);
  const xs = ms.map((m) => m.x);
  const ys = ms.map((m) => m.y);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const side = Math.max(1, Math.max(...xs) - x0, Math.max(...ys) - y0);
  const L = ms.map((m) => m.L).sort((a, b) => a - b)[ms.length >> 1] || side / 10;
  const out = [Math.max(1, Math.min(255, Math.round((L / side) * 400)))];
  for (const m of ms) {
    const x = Math.round(((m.x - x0) / side) * 511);
    const y = Math.round(((m.y - y0) / side) * 511);
    const a = Math.round(((((m.t % Math.PI) + Math.PI) % Math.PI) / Math.PI) * 64) % 64;
    const v = (x << 15) | (y << 6) | a;
    out.push(v >> 16, (v >> 8) & 255, v & 255);
  }
  return b64(out);
}
export function unpack(s) {
  const u = un64(s);
  if (!u || u.length < 4) return null;
  const L = u[0] / 400;
  const ms = [];
  for (let i = 1; i + 2 < u.length; i += 3) {
    const v = (u[i] << 16) | (u[i + 1] << 8) | u[i + 2];
    ms.push({ x: (v >> 15) / 511, y: ((v >> 6) & 511) / 511, t: ((v & 63) / 64) * Math.PI, L });
  }
  return ms;
}
// draws the map in a square; the first `upto` strokes in gold
export function drawMap(ctx, ms, x, y, size, { ink = "#4B1526", hot = "#E9B357", upto = -1, width } = {}) {
  const L = ms[0]?.L || 0.1;
  const room = L * 0.55;
  const k = size / (1 + 2 * room);
  const wide = Math.max(...ms.map((m) => m.x));
  const tall = Math.max(...ms.map((m) => m.y));
  x += ((1 - wide) / 2) * k;
  y += ((1 - tall) / 2) * k;
  ctx.lineCap = "round";
  ctx.lineWidth = width || Math.max(1.2, size * 0.011);
  ms.forEach((m, i) => {
    const c = Math.cos(m.t) * m.L * 0.42;
    const s = Math.sin(m.t) * m.L * 0.42;
    ctx.strokeStyle = i < upto ? hot : ink;
    ctx.beginPath();
    ctx.moveTo(x + (m.x + room - c) * k, y + (m.y + room - s) * k);
    ctx.lineTo(x + (m.x + room + c) * k, y + (m.y + room + s) * k);
    ctx.stroke();
  });
}

// What a tag says. Short keys keep the code small: c stitches, r speed, n flowers in the piece, d day, w
// maker, p place, k craft, m map, s sample.
export function tagText(t) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(t)) if (v !== undefined && v !== null && v !== "") q.set(k, v);
  return "1." + q;
}
export function readTag(hash) {
  const raw = String(hash || "")
    .replace(/^#/, "")
    .slice(0, 4000);
  if (!raw.startsWith("1.")) return null;
  const q = new URLSearchParams(raw.slice(2));
  const c = +q.get("c");
  const r = +q.get("r");
  const n = +(q.get("n") || 1);
  if (!(c > 0 && c < 1e6 && r > 0 && r < 1000 && n > 0 && n < 1e5)) return null;
  return {
    c,
    r,
    n,
    d: q.get("d") || "",
    w: (q.get("w") || "").slice(0, 60),
    p: (q.get("p") || "").slice(0, 60),
    k: (q.get("k") || "").slice(0, 60),
    s: q.get("s") === "1",
    m: q.get("m") ? unpack(q.get("m")) : null,
  };
}
