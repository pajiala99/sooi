// Counts threads that lie side by side (satin stitch, the filled blocks of a bagh), where the main network
// cannot tell where one long thread has its middle.
// First it finds the way: which way do the threads run here, and where is the middle of the shape? Then it
// walks across the threads down that middle, one small step at a time, and lays what it sees along each step
// into a straight strip: threads upright, side by side, however the petal bends. A second, very small network
// (model/rows.py) reads the strip and says where each thread is. No page code here, so the worker and the
// tests use this one file.
import { lab, unlike, median, mean, within, boxOf, RULES } from "./count.js";

export const ROWS = {
  gap: 7,
  cells: 24,
  beyond: 12,
  most: 8e5,
  least: 2,
  bend: 0.45,
  turn: 0.6,
  soft: 1,
  wide: 1.35,
  again: 0.5,
  thr: 0.4,
  apart: 0.42,
  zooms: [0.57, 0.66, 0.76, 0.87, 1, 1.15, 1.32, 1.52, 1.74],
  long: 8,
  slim: 6,
  piece: 0.2,
  fill: 0.3,
  vote: 0.2,
  trust: 2.4,
};
const PI = Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function blur(a, W, H, s) {
  // Gaussian, one way and then the other
  const r = Math.max(1, Math.ceil(s * 2.5));
  const k = new Float32Array(2 * r + 1);
  let t = 0;
  for (let i = -r; i <= r; i++) t += k[i + r] = Math.exp((-i * i) / (2 * s * s));
  for (let i = 0; i < k.length; i++) k[i] /= t;
  const b = new Float32Array(W * H);
  const c = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) {
      let v = 0;
      if (x >= r && x < W - r) for (let i = -r; i <= r; i++) v += k[i + r] * a[o + x + i];
      else for (let i = -r; i <= r; i++) v += k[i + r] * a[o + clamp(x + i, 0, W - 1)];
      b[o + x] = v;
    }
  }
  for (let y = 0; y < H; y++)
    for (let i = -r; i <= r; i++) {
      const o = clamp(y + i, 0, H - 1) * W;
      const q = y * W;
      const z = k[i + r];
      for (let x = 0; x < W; x++) c[q + x] += z * b[o + x];
    }
  return c;
}
// The same for a wide blur, twelve times faster: three running averages one after another are nearly a
// Gaussian, and cost the same however wide they are.
function haze(a, W, H, s) {
  let lo = Math.floor(Math.sqrt(4 * s * s + 1));
  if (lo % 2 === 0) lo--;
  const few = Math.round((12 * s * s - 3 * lo * lo - 12 * lo - 9) / (-4 * lo - 4));
  let from = Float32Array.from(a);
  let to = new Float32Array(W * H);
  const sum = new Float64Array(W);
  for (let i = 0; i < 3; i++) {
    const r = ((i < few ? lo : lo + 2) - 1) / 2;
    const n = 2 * r + 1;
    for (let y = 0; y < H; y++) {
      const o = y * W;
      const e = o + W - 1;
      let t = (r + 1) * from[o];
      for (let x = 0; x < r; x++) t += from[Math.min(e, o + x)];
      for (let x = 0; x < W; x++) {
        t += from[Math.min(e, o + x + r)] - (x ? from[Math.max(o, o + x - r - 1)] : from[o]);
        to[o + x] = t / n;
      }
    }
    [from, to] = [to, from];
    for (let x = 0; x < W; x++) {
      let t = (r + 1) * from[x];
      for (let y = 0; y < r; y++) t += from[Math.min(H - 1, y) * W + x];
      sum[x] = t;
    }
    for (let y = 0; y < H; y++) {
      const add = Math.min(H - 1, y + r) * W;
      const cut = Math.max(0, y - r - 1) * W;
      const o = y * W;
      for (let x = 0; x < W; x++) {
        sum[x] += from[add + x] - from[cut + x];
        to[o + x] = sum[x] / n;
      }
    }
    [from, to] = [to, from];
  }
  return from;
}
// the box at another size, in red, green and blue: averages when it shrinks, straight lines between pixels
// when it grows
function piece(px, w, h, box, W, H) {
  const out = [0, 1, 2].map(() => new Float32Array(W * H));
  const plan = (from, n, N, top) =>
    Array.from({ length: N }, (_, i) => {
      const r = n / N;
      const f = [];
      const v = [];
      if (r > 1) {
        const a = i * r;
        const b = Math.min(n, (i + 1) * r);
        for (let k = Math.floor(a); k < Math.ceil(b - 1e-9); k++) {
          f.push(clamp(from + k, 0, top - 1));
          v.push((Math.min(b, k + 1) - Math.max(a, k)) / (b - a));
        }
      } else {
        const c = (i + 0.5) * r - 0.5;
        const k = Math.floor(c);
        f.push(clamp(from + k, 0, top - 1), clamp(from + k + 1, 0, top - 1));
        v.push(1 - (c - k), c - k);
      }
      return [f, v];
    });
  const X = plan(box.x, box.w, W, w);
  const Y = plan(box.y, box.h, H, h);
  for (let j = 0; j < H; j++) {
    const [fy, vy] = Y[j];
    for (let i = 0; i < W; i++) {
      const [fx, vx] = X[i];
      let r = 0;
      let g = 0;
      let b = 0;
      for (let q = 0; q < fy.length; q++)
        for (let p = 0; p < fx.length; p++) {
          const k = (fy[q] * w + fx[p]) * 4;
          const z = vy[q] * vx[p];
          r += z * px[k];
          g += z * px[k + 1];
          b += z * px[k + 2];
        }
      const o = j * W + i;
      out[0][o] = r;
      out[1][o] = g;
      out[2][o] = b;
    }
  }
  return out;
}
function depth(m, W, H) {
  // how far every place inside is from the edge, about in pixels
  const D = new Float32Array(W * H);
  for (let k = 0; k < D.length; k++) D[k] = m[k] ? 1e6 : 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (!D[k]) continue;
      if (!x || !y || x === W - 1 || y === H - 1) {
        D[k] = 1;
        continue;
      }
      D[k] = Math.min(D[k], D[k - 1] + 1, D[k - W] + 1, D[k - W - 1] + 1.414, D[k - W + 1] + 1.414);
    }
  for (let y = H - 2; y > 0; y--)
    for (let x = W - 2; x > 0; x--) {
      const k = y * W + x;
      if (D[k]) D[k] = Math.min(D[k], D[k + 1] + 1, D[k + W] + 1, D[k + W + 1] + 1.414, D[k + W - 1] + 1.414);
    }
  return D;
}
function pieces(m, W, H) {
  // the separate parts of a mask, the largest first
  const seen = new Uint8Array(W * H);
  const out = [];
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || seen[s]) continue;
    const q = [s];
    seen[s] = 1;
    for (let a = 0; a < q.length; a++) {
      const k = q[a];
      const x = k % W;
      for (const j of [x ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W])
        if (j >= 0 && j < m.length && m[j] && !seen[j]) {
          seen[j] = 1;
          q.push(j);
        }
    }
    out.push(q);
  }
  return out.sort((a, b) => b.length - a.length);
}

// Her line is never exact. Inside it, everything that looks like the middle of the shape, and not like
// anything around the line, is thread. It can be one petal or a few blocks apart from each other. Small
// pieces are bits of a neighbour. lost: how much of the thread is in those, so that a wrong guess makes it
// less sure.
function threadOnly(px, w, h, box, region, at) {
  const g = Math.max(1, Math.max(box.w, box.h) / 150);
  const W = Math.max(8, Math.round(box.w / g));
  const H = Math.max(8, Math.round(box.h / g));
  const [r, gr, b] = piece(px, w, h, box, W, H);
  const col = Array.from(r, (v, k) => lab(v, gr[k], b[k]));
  const inn = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (within(region, at.x + box.x + ((x + 0.5) * box.w) / W, at.y + box.y + ((y + 0.5) * box.h) / H))
        inn[y * W + x] = 1;
  const D = depth(inn, W, H);
  const top = D.reduce((a, b) => Math.max(a, b), 0);
  const size = inn.reduce((a, b) => a + b, 0);
  const mid = (a) => [0, 1, 2].map((v) => median(a.map((c) => c[v])));
  const deep = col.filter((_, k) => D[k] > 0.45 * top);
  const tone = mid(deep);
  const whole = { W, H, m: inn, sure: false, lost: 0 };
  let out = col.filter((c, k) => !inn[k] && unlike(c, tone) > 13);
  if (out.length < 0.12 * (inn.length - size) || top < 3) return whole;
  // the cloth, and the petals of another colour beside this one
  const around = [];
  while (around.length < 4 && out.length > 0.04 * inn.length) {
    const c = mid(out);
    const near = out.filter((v) => unlike(v, c) < 14);
    around.push(near.length ? mid(near) : c);
    out = near.length ? out.filter((v) => unlike(v, c) >= 14) : [];
  }
  const m = new Uint8Array(W * H);
  const own = median(deep.map((c) => unlike(c, tone)));
  for (let k = 0; k < m.length; k++)
    if (inn[k]) {
      const a = unlike(col[k], tone);
      const b = Math.min(...around.map((c) => unlike(col[k], c)));
      m[k] = a < b || a < Math.min(2 * own, 8) ? 1 : 0;
    }
  const soft = blur(Float32Array.from(m), W, H, 1.2);
  for (let k = 0; k < m.length; k++) m[k] = inn[k] && soft[k] > 0.5 ? 1 : 0;
  const all = pieces(m, W, H);
  const kept = all.filter((q) => q.length >= ROWS.piece * all[0].length);
  const sum = (a) => a.reduce((s, q) => s + q.length, 0);
  const n = sum(kept);
  if (n < ROWS.fill * size) return whole;
  m.fill(0);
  for (const q of kept) for (const k of q) m[k] = 1;
  return { W, H, m, sure: true, lost: 1 - n / sum(all) };
}

// The shape at a size where neighbouring threads are about 7 pixels apart, and which way the threads run at
// every place in it.
export function look(px, w, h, box, mask, k) {
  const G = ROWS.gap;
  const W = Math.max(12, Math.round(box.w * k));
  const H = Math.max(12, Math.round(box.h * k));
  const n = W * H;
  const rgb = piece(px, w, h, box, W, H);
  const a = new Float32Array(n);
  const m = new Uint8Array(n);
  for (let q = 0; q < n; q++) a[q] = 0.3 * rgb[0][q] + 0.59 * rgb[1][q] + 0.11 * rgb[2][q];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      m[y * W + x] =
        mask.m[
          Math.min(mask.H - 1, Math.floor(((y + 0.5) * mask.H) / H)) * mask.W +
            Math.min(mask.W - 1, Math.floor(((x + 0.5) * mask.W) / W))
        ];
  const D = depth(m, W, H);
  const f = blur(a, W, H, ROWS.soft);
  const A = new Float32Array(n);
  const B = new Float32Array(n);
  const C = new Float32Array(n);
  const mag = [];
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const q = y * W + x;
      if (D[q] < 2) continue;
      const dx = f[q + 1] - f[q - 1];
      const dy = f[q + W] - f[q - W];
      const v = Math.hypot(dx, dy);
      A[q] = dx;
      B[q] = dy;
      C[q] = v;
      if ((x + y) % 5 === 0) mag.push(v);
    }
  // the outline and a stray thread on top are strong edges, and must not outvote the furrows
  const top = 1.5 * median(mag) + 1e-3;
  for (let q = 0; q < n; q++) {
    const v = C[q];
    if (!v) continue;
    const z = (Math.min(v, top) / v) ** 2 * Math.min(1, D[q] / (1.2 * G));
    const dx = A[q];
    const dy = B[q];
    A[q] = z * (dx * dx - dy * dy);
    B[q] = z * 2 * dx * dy;
    C[q] = z * (dx * dx + dy * dy);
  }
  const p = haze(A, W, H, ROWS.wide * G);
  const r = haze(B, W, H, ROWS.wide * G);
  const s = haze(C, W, H, ROWS.wide * G);
  const run = new Float32Array(n);
  let even = 0;
  let on = 0;
  // the threads run square to the steepest change of light
  for (let q = 0; q < n; q++) {
    run[q] = Math.atan2(r[q], p[q]) / 2 + PI / 2;
    if (m[q]) {
      on++;
      even += Math.hypot(p[q], r[q]) / (s[q] + 1e-9);
    }
  }
  return { W, H, k, m, on, D, run, rgb, even: on ? even / on : 0 };
}

// Down the middle of the shape, one pixel at a time, always square to the threads. At every step it follows
// the thread to both edges, so it stays in the middle.
export function walks(l) {
  const { W, H, m, run, D: D0 } = l;
  const G = ROWS.gap;
  const free = Uint8Array.from(m);
  const out = [];
  const near = (x, y) => clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1);
  const on = (x, y) => x >= 0 && y >= 0 && x <= W - 1 && y <= H - 1 && m[near(x, y)] === 1;
  const close = (b, a) => {
    while (b - a > PI / 2) b -= PI;
    while (a - b > PI / 2) b += PI;
    return b;
  };
  const half = (x, y, a, seen) => {
    const a0 = a;
    for (let i = 0; i < 3000; i++) {
      const b = close(run[near(x, y)], a);
      if (Math.abs(b - a) > ROWS.bend || Math.abs(b - a0) > 1.1) break;
      a = b;
      x += Math.cos(a);
      y += Math.sin(a);
      if (!on(x, y)) break;
      const z = Math.min(1, D0[near(x, y)] / G);
      seen[0] += z * Math.cos(2 * a);
      seen[1] += z * Math.sin(2 * a);
    }
  };
  // the thread through this place, from one edge to the other, always with the same edge first. A sewn thread
  // is pulled tight, so it is straight: its direction is the middle one of all the places it runs through
  const line = (x, y, up) => {
    let a = close(run[near(x, y)], up);
    const seen = [0, 0];
    half(x, y, a, seen);
    half(x, y, a + PI, seen);
    if (seen[0] || seen[1]) a = close(Math.atan2(seen[1], seen[0]) / 2, a);
    // over the midrib of a leaf the threads run another way, so it stops there
    const p = [];
    const c = Math.cos(a);
    const s = Math.sin(a);
    const reach = (w) => {
      let n = 0;
      let off = 0;
      while (n < 3000 && on(x + w * (n + 1) * c, y + w * (n + 1) * s)) {
        n++;
        off = Math.abs(close(run[near(x + w * n * c, y + w * n * s)], a) - a) > ROWS.turn ? off + 1 : 0;
        if (off > 2) return Math.max(0, n - 3);
      }
      return n;
    };
    const lo = reach(-1);
    const hi = reach(1);
    for (let i = -lo; i <= hi; i++) p.push([x + i * c, y + i * s]);
    p.a = a;
    return p;
  };
  // how much of this thread an earlier walk has crossed already
  const taken = (p) => {
    let t = 0;
    for (const [X, Y] of p) if (!free[near(X, Y)]) t++;
    return t / p.length;
  };
  const wipe = (p) => {
    for (const [X, Y] of p) {
      const q = near(X, Y);
      free[q] = 0;
      if (q + 1 < free.length) free[q + 1] = 0;
      if (q + W < free.length) free[q + W] = 0;
    }
  };
  for (let round = 0; round < 12; round++) {
    const D = depth(free, W, H);
    let k = 0;
    for (let q = 0; q < D.length; q++) if (D[q] > D[k]) k = q;
    if (D[k] < 0.8 * G) break;
    const x = k % W;
    const y = (k - x) / W;
    const first = line(x, y, run[k]);
    const rows = [first];
    const go = (side) => {
      let up = first.a;
      let [u, v] = first[first.length >> 1];
      const used = [];
      for (let i = 0; i < 3000; i++) {
        up = close(run[near(u, v)], up);
        const X = u - side * Math.sin(up);
        const Y = v + side * Math.cos(up);
        if (!on(X, Y) || !free[near(X, Y)]) break;
        const p = line(X, Y, up);
        if (p.length < 0.8 * G || taken(p) > ROWS.again) break;
        [u, v] = p[p.length >> 1];
        if (!free[near(u, v)]) break;
        side > 0 ? rows.push(p) : rows.unshift(p);
        used.push(p);
        if (used.length > 3) wipe(used.shift());
      }
      used.forEach(wipe);
    };
    go(1);
    go(-1);
    wipe(first);
    if (rows.length < 1.6 * G) {
      for (const p of rows)
        for (const [X, Y] of p)
          for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) free[near(X + i, Y + j)] = 0;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) free[near(x + i, y + j)] = 0;
      if (rows.length < 0.8 * G) continue;
    }
    out.push(rows);
  }
  return { rows: out, left: free.reduce((a, b) => a + b, 0) / Math.max(1, l.on) };
}

// One walk as a picture: every column is one step, the 24 rows go along the threads from edge to edge. A few
// steps beyond both ends show where the thread stops.
export function strip(l, rows) {
  const { W, H, rgb } = l;
  const C = ROWS.cells;
  const E = ROWS.beyond;
  const N = rows.length + 2 * E;
  const data = new Uint8Array(3 * C * N);
  const long = new Float32Array(N);
  const read = (a, x, y) => {
    x = clamp(x, 0, W - 1.001);
    y = clamp(y, 0, H - 1.001);
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = x - i;
    const v = y - j;
    const k = j * W + i;
    return (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + W] * (1 - u) + a[k + W + 1] * u) * v;
  };
  for (let i = 0; i < N; i++) {
    const j = clamp(i - E, 0, rows.length - 1);
    const p = rows[j];
    const d = i - E - j;
    const dx = -d * Math.sin(p.a);
    const dy = d * Math.cos(p.a);
    const n = p.length;
    long[i] = n;
    for (let c = 0; c < C; c++) {
      const a = (0.03 + (0.94 * c) / C) * (n - 1);
      const b = (0.03 + (0.94 * (c + 1)) / C) * (n - 1);
      const t = Math.max(1, Math.round(b - a));
      let r = 0;
      let g = 0;
      let e = 0;
      for (let q = 0; q < t; q++) {
        const f = a + ((q + 0.5) * (b - a)) / t;
        const z = Math.min(n - 1, Math.floor(f));
        const y = Math.min(n - 1, z + 1);
        const o = f - z;
        const X = p[z][0] * (1 - o) + p[y][0] * o + dx;
        const Y = p[z][1] * (1 - o) + p[y][1] * o + dy;
        r += read(rgb[0], X, Y);
        g += read(rgb[1], X, Y);
        e += read(rgb[2], X, Y);
      }
      data[c * N + i] = r / t;
      data[(C + c) * N + i] = g / t;
      data[(2 * C + c) * N + i] = e / t;
    }
  }
  return { data, long, N };
}

// The region she drew (or the app found), with some room around it, ready to look at in any size. A part so
// large that this size would take a cheap phone too long is not looked at: it is not one petal. at: where
// these pixels sit in the photo, if they are only a piece of it (around() in counter.js cuts a piece that is
// just large enough).
export function open(px, w, h, region, at = { x: 0, y: 0 }) {
  const a = boxOf(region);
  if (!a) return null;
  const b = { ...a, x: a.x - at.x, y: a.y - at.y };
  const pad = 0.1 * Math.max(b.w, b.h) + 4;
  const x = Math.max(0, Math.floor(b.x - pad));
  const y = Math.max(0, Math.floor(b.y - pad));
  const box = {
    x,
    y,
    w: Math.min(w, Math.ceil(b.x + b.w + pad)) - x,
    h: Math.min(h, Math.ceil(b.y + b.h + pad)) - y,
  };
  const mask = threadOnly(px, w, h, box, region, at);
  const big = (gap) => box.w * box.h * (ROWS.gap / gap) ** 2 > ROWS.most;
  return {
    box,
    mask,
    big,
    at: (gap) => {
      const k = ROWS.gap / gap;
      if (Math.min(box.w, box.h) * k < ROWS.least * ROWS.gap || big(gap)) return null;
      const l = look(px, w, h, box, mask, k);
      return { ...l, ...walks(l) };
    },
  };
}

// The tops of the first line of the answer, the highest first, never closer together than .42 of the spacing.
// The twin of peaks() in model/rows.py.
export function peaks(o, N) {
  const at = [];
  const keep = [];
  for (let i = 0; i < N; i++)
    if (o[i] > ROWS.thr && o[i] >= (i ? o[i - 1] : -1) && o[i] > (i + 1 < N ? o[i + 1] : -1)) at.push(i);
  at.sort((a, b) => o[b] - o[a] || a - b);
  for (const i of at)
    if (keep.every((j) => Math.abs(i - j) >= ROWS.apart * Math.min(o[N + i], o[N + j]))) keep.push(i);
  return keep.sort((a, b) => a - b);
}

// read(data, rest, N) runs the small network on one strip and gives its three lines: a thread is here, how
// far apart the threads are, how many threads per step.
// Out: the marks, and everything that can give a wrong count away. second and third count in two other ways:
// all threads per step added up, and the length of the walk shared out by the spacing.
async function reading(o, gap, read) {
  const l = o.at(gap);
  const E = ROWS.beyond;
  const marks = [];
  const apart = [];
  const steps = [];
  const off = [];
  if (!l || !l.rows.length) return null;
  let second = 0;
  let third = 0;
  for (const [walk, rows] of l.rows.entries()) {
    if (rows.length < 5) continue;
    const s = strip(l, rows);
    const n = s.N;
    const N = (n + 15) & ~15;
    const data = new Float32Array(3 * ROWS.cells * N);
    const rest = new Float32Array(2 * N);
    for (let r = 0; r < 3 * ROWS.cells; r++) for (let i = 0; i < n; i++) data[r * N + i] = s.data[r * n + i];
    for (let i = 0; i < n; i++) {
      rest[i] = i >= E && i < n - E ? 1 : 0;
      rest[N + i] = Math.log(Math.max(1, s.long[i]) / ROWS.gap) / 2;
    }
    const a = await read(data, rest, N);
    const at = peaks(a, N).filter((i) => i >= E - 1 && i <= n - E);
    for (let i = E - 1; i <= n - E; i++) {
      second += a[2 * N + i];
      third += 1 / Math.max(1.5, a[N + i]);
    }
    for (let i = 1; i < at.length; i++) {
      const d = at[i] - at[i - 1];
      steps.push(d);
      off.push(Math.abs(Math.log((2 * d) / (a[N + at[i]] + a[N + at[i - 1]]))) > 0.4 ? 1 : 0);
    }
    for (const i of at) {
      const p = rows[Math.min(rows.length - 1, Math.max(0, i - E))];
      const q = p[p.length >> 1];
      const w = a[N + i];
      apart.push(w);
      marks.push({
        x: q[0] / l.k + o.box.x,
        y: q[1] / l.k + o.box.y,
        t: ((p.a % PI) + PI) % PI,
        L: p.length / l.k,
        w: w / l.k,
        p: a[i],
        row: walk,
      });
    }
  }
  const count = marks.length;
  const step = median(apart);
  const usual = median(steps);
  if (!count) return null;
  return {
    marks,
    count,
    second,
    third,
    step,
    gap: step / l.k,
    sure: mean(marks.map((m) => m.p)),
    doubt: marks.filter((m) => m.p < 0.7).length / count,
    holes: off.length ? mean(off) : 1,
    ragged: usual ? Math.min(1, median(steps.map((v) => Math.abs(v - usual))) / usual) : 1,
    long: (median(marks.map((m) => m.L)) * l.k) / step,
    left: Math.min(1, l.left + o.mask.lost),
    even: l.even,
  };
}

// px: photo pixels (RGBA). region: the shape, from regionFrom() or regionOf(). gap: a first guess of the
// distance between threads, in photo pixels. It can be off by almost two times either way, so it looks at
// nine sizes and pick() chooses.
export async function ridges(px, w, h, region, gap, read, at) {
  const o = open(px, w, h, region, at);
  if (!o) return null;
  if (o.big(gap)) return { big: true };
  const looks = [];
  for (const z of ROWS.zooms) {
    const from = clamp(gap * z, 1.5, 60);
    const r = from === looks.at(-1)?.from ? null : await reading(o, from, read);
    if (r?.count) looks.push({ from, ...r });
  }
  const b = pick(looks);
  return b && { ...b, looks: looks.map(({ marks, ...q }) => q) };
}

// The chance that one look counted right, to within 12 in 100. In the right size its three counts agree, the
// threads are evenly spaced, and a little closer or further away it counts about the same.
// In a wrong one it takes two threads for one, or the shine and the shade of one thread for two. The weights
// come from drawn shapes the network never learned from: model/trust.py.
export const TRUST = {
  one: 4.52,
  second: -3.66,
  third: -0.4,
  holes: -0.8,
  doubt: -3.66,
  ragged: -1.93,
  size: 0.09,
  size2: -1.94,
  long: 0.11,
  few: -0.1,
  left: -4.97,
  hold: -5.29,
};
const apartBy = (a, b) => Math.min(1, Math.abs(Math.log(Math.max(a, 0.5) / Math.max(b, 0.5))));
export function signs(r, near) {
  const z = Math.log(r.step / 6);
  return {
    one: 1,
    second: apartBy(r.count, r.second),
    third: apartBy(r.count, r.third),
    holes: r.holes,
    doubt: r.doubt,
    ragged: r.ragged,
    size: z,
    size2: z * z,
    long: Math.log(Math.max(1, r.long) / 12),
    few: Math.log(Math.max(4, r.count) / 30),
    left: r.left,
    hold: near.length ? mean(near.map((q) => apartBy(q.count, r.count))) : 1,
  };
}
// Every look then votes, with its chance, for the counts near its own, and the look with the most votes wins.
// So two sizes that agree beat one that is sure of itself.
export function pick(looks) {
  const p = looks.map((r, i) => {
    const s = signs(r, [looks[i - 1], looks[i + 1]].filter(Boolean));
    let v = 0;
    for (const k in TRUST) v += TRUST[k] * s[k];
    return 1 / (1 + Math.exp(-v));
  });
  let best = null;
  looks.forEach((r, i) => {
    const score = looks.reduce(
      (s, q, j) => s + p[j] * Math.exp(-((Math.log(q.count / r.count) / ROWS.vote) ** 2)),
      0,
    );
    if (!best || score > best.score) best = { ...r, score, chance: p[i] };
  });
  return best;
}

// Which of the two counters to believe, for a part she drew a line around. The main network is good at
// stitches that stand apart. Where long threads lie side by side it often counts one thread twice or two as
// one, however sure it sounds, so from RULES.askSlim on it is not believed at all: this counter has to be
// sure, or there is no price. That both agree is no proof: on shapes where this one was unsure they were
// often wrong together. She is always asked to look at the lines. Where the main network finds next to
// nothing there is no price, however sure this one is: a reel of thread, laid yarn or a striped cloth has
// threads side by side too, and only the main network was taught that those are not embroidery.
export function settle(j, q) {
  if (!q) return j;
  const slim = median(j.marks.map((m) => m.L / m.w));
  if (
    !q.big &&
    q.score > ROWS.trust &&
    q.long >= ROWS.long &&
    slim >= ROWS.slim &&
    j.marks.length >= RULES.minMarks
  )
    return {
      ...j,
      marks: q.marks,
      count: q.count,
      second: Math.round(q.second),
      sure: +q.sure.toFixed(3),
      agree: +(Math.min(q.count, q.second) / Math.max(q.count, q.second)).toFixed(3),
      hazy: false,
      flag: "check",
      rows: true,
    };
  // big: far more than one petal, so she is asked to draw around one
  return ["ok", "check"].includes(j.flag) && slim >= RULES.askSlim
    ? { ...j, flag: "tight", ...(q.big && { big: true }) }
    : j;
}

// The app's own path, also used by the tests. j: what the main network's judge() said, scale: the size it
// looked at. Only for a part she drew a line around herself, and never on a blurred or far photo.
export async function second(j, scale, px, w, h, region, at, read) {
  if (!region?.drawn || ["blur", "far"].includes(j.flag)) return j;
  return settle(j, await ridges(px, w, h, region, (j.width ? j.width / scale : 10) / 1.3, read, at));
}
