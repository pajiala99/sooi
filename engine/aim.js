// What the live camera works out between two counts, many times a second: is there enough light, where has the
// cloth gone since the last count, and what to tell her. Pure sums, no page code: tests/units.mjs runs it.
import { median } from "./count.js";
import { SAME } from "./align.js";

// It works on a small grey picture of what the camera sees, N pixels a side.
export const N = 96;
export const AIM = {
  // mean brightness, 0 to 255. Below this the thread is lost in the camera's own noise
  dark: 45,
  // moving faster than this smears the threads (parts of the picture a second)
  fast: 0.4,
  // how alike the two pictures must be, 0 to 1, for the lines to stay on the cloth
  alike: 0.55,
  // less change of brightness than this is a wall or a table: nothing to follow
  plain: 3,
  // a flower nearer to the edge than this is cut off (part of the picture)
  edge: 0.012,
  // thread thinner than this, in pixels of the picture that is counted, needs a closer look
  thin: 6,
  // the newest counts it takes the middle of, and how far another one may be off (part of it, and stitches)
  keep: 5,
  odd: 0.3,
  few: 3,
  // after the first count only the flower is looked at, with this much room around it
  room: 0.15,
  // and only while it is this near to the middle (part of the picture)
  near: 0.2,
};

// RGBA pixels to brightness
export function grey(px) {
  const g = new Float32Array(px.length / 4);
  for (let i = 0, k = 0; i < g.length; i++, k += 4) g[i] = 0.3 * px[k] + 0.59 * px[k + 1] + 0.11 * px[k + 2];
  return g;
}
export function light(g) {
  let s = 0;
  for (const v of g) s += v;
  return s / g.length;
}

// ---- following the cloth ----
// The method is Lucas and Kanade's, in the form by Baker and Matthews (2004): the first picture is prepared
// once, then each new one is slid, turned and sized until the two differ least. Three sizes, from coarse to
// fine, so that a big move is found too.
const SIZES = [N / 4, N / 2, N];
const soften = (g, n) => {
  const o = new Float32Array(n * n);
  const r = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      r[y * n + x] =
        (g[y * n + Math.max(0, x - 1)] + 2 * g[y * n + x] + g[y * n + Math.min(n - 1, x + 1)]) / 4;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      o[y * n + x] =
        (r[Math.max(0, y - 1) * n + x] + 2 * r[y * n + x] + r[Math.min(n - 1, y + 1) * n + x]) / 4;
  return o;
};
const halve = (g, n) => {
  const m = n / 2;
  const o = new Float32Array(m * m);
  for (let y = 0; y < m; y++)
    for (let x = 0; x < m; x++) {
      const k = 2 * y * n + 2 * x;
      o[y * m + x] = (g[k] + g[k + 1] + g[k + n] + g[k + n + 1]) / 4;
    }
  return o;
};
const sizes = (g) => {
  const c = soften(g, N);
  const b = soften(halve(c, N), N / 2);
  return [soften(halve(b, N / 2), N / 4), b, c];
};
// solves H d = v for the four unknowns
function solve(H, v) {
  const A = [0, 1, 2, 3].map((i) => [...H.slice(4 * i, 4 * i + 4), v[i]]);
  for (let i = 0; i < 4; i++) {
    let p = i;
    for (let j = i + 1; j < 4; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
    [A[i], A[p]] = [A[p], A[i]];
    if (Math.abs(A[i][i]) < 1e-9) return null;
    for (let j = 0; j < 4; j++)
      if (j !== i) {
        const f = A[j][i] / A[i][i];
        for (let k = i; k < 5; k++) A[j][k] -= f * A[i][k];
      }
  }
  return A.map((r, i) => r[4] / r[i]);
}
// For every pixel: how its brightness changes when the picture grows, turns, moves right or moves down.
// Places are measured from the middle of the picture, in parts of its side, so that one answer fits all sizes.
function prepare(g, n) {
  const S = new Float32Array(4 * n * n);
  const H = new Float64Array(16);
  const c = (n - 1) / 2;
  for (let y = 1; y < n - 1; y++)
    for (let x = 1; x < n - 1; x++) {
      const k = y * n + x;
      const a = ((g[k + 1] - g[k - 1]) / 2) * n;
      const b = ((g[k + n] - g[k - n]) / 2) * n;
      const u = (x - c) / n;
      const v = (y - c) / n;
      const s = [a * u + b * v, b * u - a * v, a, b];
      for (let i = 0; i < 4; i++) {
        S[4 * k + i] = s[i];
        for (let j = 0; j < 4; j++) H[4 * i + j] += s[i] * s[j];
      }
    }
  return { g, n, S, H };
}
// Lays the new picture over the first one as T says, and measures what is still different.
// Gives how alike they are, and the next small step that makes them more alike.
function compare({ g, n, S, H }, now, T) {
  const c = (n - 1) / 2;
  const was = [];
  const is = [];
  const at = [];
  for (let y = 1; y < n - 1; y++)
    for (let x = 1; x < n - 1; x++) {
      const X = T.a * (x - c) - T.b * (y - c) + T.x * n + c;
      const Y = T.b * (x - c) + T.a * (y - c) + T.y * n + c;
      if (!(X >= 0 && Y >= 0 && X < n - 1 && Y < n - 1)) continue;
      const i = Math.floor(X);
      const j = Math.floor(Y);
      const u = X - i;
      const v = Y - j;
      const q = j * n + i;
      at.push(y * n + x);
      was.push(g[y * n + x]);
      is.push(
        (now[q] * (1 - u) + now[q + 1] * u) * (1 - v) + (now[q + n] * (1 - u) + now[q + n + 1] * u) * v,
      );
    }
  const m = at.length;
  // most of the first picture has left the view
  if (m < 0.3 * n * n) return null;
  let p = 0;
  let q = 0;
  for (let i = 0; i < m; i++) {
    p += was[i];
    q += is[i];
  }
  p /= m;
  q /= m;
  let pp = 0;
  let qq = 0;
  let pq = 0;
  for (let i = 0; i < m; i++) {
    pp += (was[i] - p) ** 2;
    qq += (is[i] - q) ** 2;
    pq += (was[i] - p) * (is[i] - q);
  }
  const alike = pp && qq ? pq / Math.sqrt(pp * qq) : 0;
  // the camera makes the picture brighter and darker by itself, and that is not a move
  const k = qq ? Math.sqrt(pp / qq) : 1;
  const v = [0, 0, 0, 0];
  for (let i = 0; i < m; i++) {
    const e = (is[i] - q) * k - (was[i] - p);
    for (let j = 0; j < 4; j++) v[j] += S[4 * at[i] + j] * e;
  }
  return { alike, step: solve(H, v) };
}
// T, and then the step backwards
function less(T, [grow, turn, x, y]) {
  const a = 1 + grow;
  const s = a * a + turn * turn;
  const A = (T.a * a + T.b * turn) / s;
  const B = (T.b * a - T.a * turn) / s;
  return { a: A, b: B, x: T.x - (A * x - B * y), y: T.y - (B * x + A * y) };
}
// Remembers one picture of the cloth. next(picture) says where the cloth is now: {a, b, x, y}, to use with
// move() in align.js on places measured from the middle, in parts of the picture's side. null: it is lost.
export function follow(first) {
  const base = sizes(first).map((g, i) => prepare(g, SIZES[i]));
  let T = SAME;
  return (picture) => {
    const now = sizes(picture);
    let P = T;
    let alike = 0;
    for (let i = 0; i < 3; i++)
      for (let k = 0; k < [10, 6, 5][i]; k++) {
        const r = compare(base[i], now[i], P);
        if (!r?.step) return null;
        alike = r.alike;
        P = less(P, r.step);
        if (!(Math.hypot(P.a - 1, P.b) < 0.5)) return null;
        if (Math.hypot(...r.step) < 0.02 / SIZES[i]) break;
      }
    if (alike < AIM.alike) return null;
    T = P;
    return { ...T };
  };
}
// how far apart two answers are, in parts of the picture: the middle and the corners count
export const drift = (A, B) => Math.hypot(A.x - B.x, A.y - B.y) + Math.hypot(A.a - B.a, A.b - B.b) / 2;
// first A, then B
export const chain = (A, B) => ({
  a: B.a * A.a - B.b * A.b,
  b: B.b * A.a + B.a * A.b,
  x: B.a * A.x - B.b * A.y + B.x,
  y: B.b * A.x + B.a * A.y + B.y,
});
// how much the brightness changes across the picture
export function busy(g) {
  const m = light(g);
  let s = 0;
  for (const v of g) s += Math.abs(v - m);
  return s / g.length;
}

// ---- what to tell her ----
// One thing at a time, the most important first. got: the last count (see count({ middle: true }) in
// counter.js), side: the side of the picture it counted in.
//   dark   more light            still   hold it still      look    still looking
//   point  no stitches here      closer  come closer        sharp   not sharp
//   cut    the flower is cut off tight   can't be counted   good    take the photo
export function advice({ dark, moving, got, side }) {
  if (dark) return "dark";
  if (moving) return "still";
  if (!got) return "look";
  const { flag, box } = got;
  if (flag === "blur") return "sharp";
  if (flag === "none") return got.hazy ? "sharp" : "point";
  const thread = got.scale ? got.width / got.scale : 0;
  if (flag === "far" || thread < AIM.thin) return "closer";
  const e = AIM.edge * side;
  if (box && (box.x < e || box.y < e || box.x + box.w > side - e || box.y + box.h > side - e)) return "cut";
  return flag === "tight" ? "tight" : "good";
}
// the number to show: the middle one of the newest counts, so that it does not jump about
export const settle = (counts) => Math.round(median(counts.slice(-AIM.keep)));
// does this answer fit the ones before it? was: the answer before, counts: the counts so far
export const fits = (got, was, counts) =>
  !counts.length ||
  (!got.box === !was?.box && Math.abs(got.count - settle(counts)) <= AIM.odd * settle(counts) + AIM.few);
// Where the flower is now, with some room around it, so that only this piece has to be looked at. null when it
// has moved away from the middle, or nearly fills the picture anyway.
export function around(box, T, side) {
  if (!box) return null;
  const at = (x, y) => [T.a * x - T.b * y + T.x + 0.5, T.b * x + T.a * y + T.y + 0.5];
  const p = [
    [box.x, box.y],
    [box.x + box.w, box.y],
    [box.x, box.y + box.h],
    [box.x + box.w, box.y + box.h],
  ].map(([x, y]) => at(x / side - 0.5, y / side - 0.5));
  const x0 = Math.min(...p.map((q) => q[0]));
  const x1 = Math.max(...p.map((q) => q[0]));
  const y0 = Math.min(...p.map((q) => q[1]));
  const y1 = Math.max(...p.map((q) => q[1]));
  if (Math.hypot((x0 + x1) / 2 - 0.5, (y0 + y1) / 2 - 0.5) > AIM.near) return null;
  const r = AIM.room * Math.max(x1 - x0, y1 - y0);
  const a = Math.max(0, x0 - r);
  const b = Math.max(0, y0 - r);
  const w = Math.min(1, x1 + r) - a;
  const h = Math.min(1, y1 + r) - b;
  return w * h > 0.8 ? null : { x: a * side, y: b * side, w: w * side, h: h * side };
}
// true when the flower goes on past the piece that was looked at
export const spills = (box, area, side) =>
  !!area &&
  !!box &&
  ((area.x > 1 && box.x < area.x + 4) ||
    (area.y > 1 && box.y < area.y + 4) ||
    (area.x + area.w < side - 1 && box.x + box.w > area.x + area.w - 4) ||
    (area.y + area.h < side - 1 && box.y + box.h > area.y + area.h - 4));
