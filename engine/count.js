// The rules that turn the network's answer into stitches, a count and a decision. No page code here, so the
// worker, the pages and the tests all use this one file. marks() is the twin of model/decode.py;
// tests/parity.py checks that they agree.
//
// A mark is {x, y, t, L, w, p}: middle, angle, length, thread width (all in photo pixels) and how sure the
// network is.

export const RULES = {
  // keep these equal to model/decode.py. The last two: two rays of a wheel nearly touch in the middle, but
  // their far ends are a thread apart
  thr: 0.4,
  angle: (28 * Math.PI) / 180,
  across: 0.5,
  along: 0.5,
  onThread: 0.45,
  fanMiddle: 0.2,
  fanTip: 0.75,
  // the zoom: thread about 10 px wide, never more than 1536 px a side; looks closer than 384 px only see a
  // piece of the photo
  want: 10,
  ladder: [160, 256, 384, 576, 864, 1296],
  piece: 384,
  long: 1536,
  live: 1080,
  finer: 0.72,
  fill: 0.5,
  own: 0.8,
  // Stitches that stand alone, as in running stitch, are read best a little smaller. From too close the network
  // takes one apart into its strands: it marks a tenth of them twice or more and is no surer than before. alone:
  // how many must stand alone. strands: a petal that passes for a stitch from far away has more threads than this
  wantAlone: 6.5,
  alone: 0.5,
  twice: 0.1,
  strands: 2.6,
  // telling two touching flowers apart: how far around a stitch its flower reaches (in thread widths), and
  // how narrow a neck must be to be cut (tips that touch are under 0.25, the centre of a real flower is over
  // 0.36)
  fillIn: 0.8,
  neck: 0.34,
  // threads this many times as long as wide, or more, are taken to lie side by side, so the answer to "how
  // many lines are on one stitch" holds for them
  side: 5.2,
  // the longer and thinner the lines, the more often this network counts one thread twice or two as one.
  // Above slim no price, above askSlim she is asked to check. Worked out from drawn shapes full of thread and
  // from ordinary drawn flowers
  slim: 10,
  askSlim: 8,
  // marks on the pattern printed or traced on a coloured cloth are left out: how near they are to a shade of
  // the cloth, what counts as sure, how many of them may be sure, and at most this share of all marks. stain:
  // 0 turns it off
  stain: 22,
  stainSure: 0.6,
  stainFew: 0.25,
  stainMost: 0.3,
  // when to refuse; model/refuse.py works these out from drawn photos
  minMarks: 5,
  tightSure: 0.54,
  tightAgree: 0.74,
  tightCover: 0.5,
  tightReach: 0.82,
  tightBare: 0.2,
  thin: 4.6,
  blur: 0.45,
  blurSure: 0.68,
  // a thin thread looks a little soft for its size even in a sharp photo. So when the crispest edges in the
  // picture are this narrow (in its own pixels), this lower limit holds. Not for a photo with so few pixels
  // that it had to be enlarged
  crisp: 1.5,
  blurCrisp: 0.4,
  // out of focus: no price above soft, a warning above softAsk, unless the threads are so big (ten times
  // wider) that it does not matter
  soft: 4.2,
  softAsk: 3,
  softFor: 0.1,
  // when to give the count but ask her to check it. Reach: how much of the thread she sees has a mark on it
  askAgree: 0.86,
  askSure: 0.61,
  askSharp: 0.42,
  askReach: 0.9,
  askBare: 0.1,
};
const PI = Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const median = (a) => {
  if (!a.length) return 0;
  const s = Float64Array.from(a).sort();
  const k = s.length >> 1;
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
};
export const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
// smallest angle between two lines
export const turn = (a, b) => Math.abs(((((a - b + PI / 2) % PI) + PI) % PI) - PI / 2);

// o: the answer, 7 pictures of H x W one after another (see model/net.py). Returns marks in pixels of the
// picture the network saw.
export function marks(o, H, W, thr = RULES.thr) {
  const n = H * W;
  const at = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      const p = o[k];
      if (!(p > thr)) continue;
      let top = true;
      for (let dy = -1; dy <= 1 && top; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const yy = y + dy;
          const xx = x + dx;
          const q = yy < 0 || xx < 0 || yy >= H || xx >= W ? -1 : o[yy * W + xx];
          if (dy > 0 || (dy === 0 && dx > 0) ? !(p > q) : !(p >= q)) {
            top = false;
            break;
          }
        }
      if (top) at.push(k);
    }
  at.sort((a, b) => o[b] - o[a] || a - b);
  const keep = [];
  const near = new Map();
  const shift = (a, b, m) => {
    const d = a - 2 * m + b;
    return d >= -1e-6 ? 0 : clamp((0.5 * (a - b)) / d, -0.5, 0.5);
  };
  for (const k of at) {
    const y = (k / W) | 0;
    const x = k % W;
    const p = o[k];
    const t = Math.atan2(o[2 * n + k], o[n + k]) / 2;
    const L = clamp(Math.exp(o[3 * n + k]) * 32, 3, 600);
    const w = clamp(Math.exp(o[4 * n + k]) * 10, 1.5, 120);
    const cx = (x + 0.5 + (x > 0 && x < W - 1 ? shift(o[k - 1], o[k + 1], p) : 0)) * 2;
    const cy = (y + 0.5 + (y > 0 && y < H - 1 ? shift(o[k - W], o[k + W], p) : 0)) * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    let on = 0;
    for (let i = 0; i < 9; i++) {
      const u = (-0.35 + (0.7 * i) / 8) * L;
      const a = clamp(Math.floor((cx + u * c) / 2), 0, W - 1);
      const b = clamp(Math.floor((cy + u * s) / 2), 0, H - 1);
      on += o[5 * n + b * W + a];
    }
    if (on / 9 < RULES.onThread) continue;
    const gx = Math.floor(cx / 32);
    const gy = Math.floor(cy / 32);
    const r = Math.floor(L / 64) + 2;
    let dup = false;
    for (let yy = gy - r; yy <= gy + r && !dup; yy++)
      for (let xx = gx - r; xx <= gx + r && !dup; xx++)
        for (const q of near.get(yy * 4096 + xx) || []) {
          const dx = cx - q.x;
          const dy = cy - q.y;
          const qc = Math.cos(q.t);
          const qs = Math.sin(q.t);
          const d = turn(t, q.t);
          const across = Math.abs(-dx * qs + dy * qc);
          const thin = Math.min(w, q.w);
          const fan =
            across > RULES.fanMiddle * thin &&
            across + 0.5 * Math.min(L, q.L) * Math.sin(d) > RULES.fanTip * thin;
          if (
            (d < RULES.angle &&
              across < RULES.across * thin &&
              Math.abs(dx * qc + dy * qs) < RULES.along * Math.max(L, q.L) &&
              !fan) ||
            dx * dx + dy * dy < 9
          ) {
            dup = true;
            break;
          }
        }
    if (dup) continue;
    const m = { x: cx, y: cy, t, L, w, p };
    const g = gy * 4096 + gx;
    keep.push(m);
    near.has(g) ? near.get(g).push(m) : near.set(g, [m]);
  }
  return keep;
}

export const sum = (o, H, W, ch) => {
  let s = 0;
  const n = H * W;
  for (let k = ch * n; k < (ch + 1) * n; k++) s += o[k];
  return s;
};

// One look at one size: how many marks, the second count, the thread width, and a score for "this is the
// right size".
// box: the piece of the photo it looked at, in photo pixels.
function look(s, a, box) {
  const m = marks(a.o, a.H, a.W, 0.3);
  const n = m.length;
  const d = sum(a.o, a.H, a.W, 6);
  const sure = mean(m.map((q) => q.p));
  const agree = n && d > 0 ? Math.min(n, d) / Math.max(n, d) : 0;
  // how much of the thread it sees has a mark on it
  const own =
    n < RULES.minMarks
      ? 0
      : filled({ s, a }, { m, s, box: { x: 0, y: 0, w: (2 * a.W) / s, h: (2 * a.H) / s } });
  return {
    s,
    a,
    m,
    n,
    d,
    box,
    own,
    w: median(m.map((q) => q.w)),
    alone: alone(m, a),
    sure,
    agree,
    score: n < RULES.minMarks ? 0 : sure * agree * agree * Math.min(1, own / RULES.own),
  };
}
// How many of the marked stitches stand alone, with cloth on both sides. Darning and satin stitch lie side by
// side.
function alone(ms, { o, H, W }) {
  const thread = (x, y) => {
    const i = Math.floor(x / 2);
    const j = Math.floor(y / 2);
    return i < 0 || j < 0 || i >= W || j >= H ? 0 : o[5 * H * W + j * W + i];
  };
  const free = ms.filter((m) => {
    const c = Math.cos(m.t);
    const s = Math.sin(m.t);
    const v = 0.5 * m.w + Math.max(3, 0.6 * m.w);
    return [-v, v].every(
      (v) =>
        mean([-0.25, 0, 0.25].map((u) => thread(m.x + c * u * m.L - s * v, m.y + s * u * m.L + c * v))) <
        0.35,
    );
  });
  return ms.length ? free.length / ms.length : 0;
}
// What the closer look l makes of the stitches that look b marked once: the share of them that now has more
// than one mark, and how many marks they have on average.
function doubled(b, l) {
  const n = new Array(b.m.length).fill(0);
  for (const q of l.m) {
    const x = (q.x / l.s + l.box.x - b.box.x) * b.s;
    const y = (q.y / l.s + l.box.y - b.box.y) * b.s;
    let at = -1;
    let near = 1;
    for (const [k, m] of b.m.entries()) {
      const c = Math.cos(m.t);
      const s = Math.sin(m.t);
      const d = Math.max(
        Math.abs((x - m.x) * c + (y - m.y) * s) / (0.55 * m.L),
        Math.abs((y - m.y) * c - (x - m.x) * s) / (0.65 * m.w),
      );
      if (d < near) {
        near = d;
        at = k;
      }
    }
    if (at >= 0) n[at]++;
  }
  const found = n.filter((v) => v);
  return { share: mean(found.map((v) => +(v > 1))), each: mean(found) };
}
// The square of the photo, k pixels a side, with the most thread in it as far as this look can tell.
function busiest(l, k, w, h) {
  const { o, H, W } = l.a;
  const n = H * W;
  const c = 2 / l.s;
  const bw = Math.min(k, w);
  const bh = Math.min(k, h);
  const kx = Math.min(W, Math.round(bw / c));
  const ky = Math.min(H, Math.round(bh / c));
  const I = new Float64Array((H + 1) * (W + 1));
  let best = -1;
  let bx = 0;
  let by = 0;
  for (let y = 0; y < H; y++) {
    let r = 0;
    for (let x = 0; x < W; x++) {
      r += o[5 * n + y * W + x];
      I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + r;
    }
  }
  const step = Math.max(1, Math.round(Math.min(kx, ky) / 8));
  const stops = (a, b) => {
    const v = [];
    for (let i = 0; i < a - b; i += step) v.push(i);
    v.push(Math.max(0, a - b));
    return v;
  };
  // the middle of the photo wins a draw
  for (const y of stops(H, ky))
    for (const x of stops(W, kx)) {
      const v =
        I[(y + ky) * (W + 1) + x + kx] -
        I[y * (W + 1) + x + kx] -
        I[(y + ky) * (W + 1) + x] +
        I[y * (W + 1) + x];
      const mid = 1 - 0.1 * Math.hypot((x + kx / 2) / W - 0.5, (y + ky / 2) / H - 0.5);
      if (v * mid > best) {
        best = v * mid;
        bx = x;
        by = y;
      }
    }
  return {
    x: Math.round(clamp(l.box.x + bx * c, 0, w - bw)),
    y: Math.round(clamp(l.box.y + by * c, 0, h - bh)),
    w: Math.floor(bw),
    h: Math.floor(bh),
  };
}
// How much of the thread that look a saw is covered by the marks of the closer look b. Real stitches fill it;
// the weave of the cloth does not.
function filled(a, b, ok = null) {
  const { o, H, W } = a.a;
  const n = H * W;
  const c = 2 / a.s;
  // where look a itself lies, if it only saw a piece of the photo
  const { x: X, y: Y } = a.box || { x: 0, y: 0 };
  const on = new Uint8Array(n);
  let all = 0;
  let hit = 0;
  for (const m of b.m) {
    const x = m.x / b.s + b.box.x - X;
    const y = m.y / b.s + b.box.y - Y;
    const L = m.L / b.s / 2;
    const w = (m.w / b.s) * 0.65 + c * 0.35;
    const r = L + w;
    const C = Math.cos(m.t);
    const S = Math.sin(m.t);
    for (let j = Math.max(0, Math.floor((y - r) / c)); j <= Math.min(H - 1, Math.floor((y + r) / c)); j++)
      for (let i = Math.max(0, Math.floor((x - r) / c)); i <= Math.min(W - 1, Math.floor((x + r) / c)); i++) {
        const dx = (i + 0.5) * c - x;
        const dy = (j + 0.5) * c - y;
        if (Math.abs(dx * C + dy * S) <= L && Math.abs(-dx * S + dy * C) <= w) on[j * W + i] = 1;
      }
  }
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = X + (i + 0.5) * c;
      const y = Y + (j + 0.5) * c;
      const k = j * W + i;
      if (
        o[5 * n + k] <= 0.5 ||
        x < b.box.x ||
        y < b.box.y ||
        x >= b.box.x + b.box.w ||
        y >= b.box.y + b.box.h ||
        (ok && !ok(x, y))
      )
        continue;
      all++;
      hit += on[k];
    }
  return all < 30 ? 1 : hit / all;
}

// Finds the size at which the thread is read best, then counts there.
// see(s, box) must return the network's answer for the photo, or for a piece of it, at scale s. from: a scale
// that is already known to be about right. live: for the live camera, which asks her to come closer instead of
// enlarging a thin thread. want: how wide the thread should be for the network. closer() gives from and want.
export async function measure(see, w, h, from, thr = RULES.thr, live = false, want = RULES.want) {
  const long = Math.max(w, h);
  const whole = { x: 0, y: 0, w, h };
  const top = live ? Math.min(1, RULES.live / long) : Math.min(2, RULES.long / long);
  const low = Math.min(top, 96 / long);
  const tried = [];
  let best = null;
  let last = 0;
  let wide = null;
  // the looks at the whole photo in which it could read something
  const seen = [];
  const go = async (s, box = whole) => {
    const l = look(s, await see(s, box), box);
    tried.push([
      +s.toFixed(3),
      l.n,
      +l.d.toFixed(1),
      +l.w.toFixed(1),
      +l.sure.toFixed(3),
      +l.score.toFixed(3),
      box === whole ? 1 : 0,
      +l.own.toFixed(2),
      +l.alone.toFixed(2),
    ]);
    if (box === whole) {
      wide = l;
      if (l.score) seen.push(l);
    }
    return l;
  };
  // has the closer look l taken lone stitches apart that look b saw whole?
  const split = (b, l) => {
    if (b === l || b.s >= l.s || b.alone < RULES.alone || l.sure >= b.sure + 0.01) return false;
    // it can only tell if it saw most of them itself
    if (b.box === l.box && l.n > RULES.strands * b.n) return false;
    // one look from far away can take petals for lone stitches, two hardly ever do
    if (seen.filter((v) => v !== l && v.alone >= RULES.alone).length < 2) return false;
    const { share, each } = doubled(b, l);
    return share > RULES.twice && each < RULES.strands;
  };
  if (from) {
    best = await go(clamp(from, low, top));
    if (best.alone < RULES.alone) want = RULES.want;
  }
  // from far to near
  else
    for (const side of RULES.ladder) {
      const s = Math.min(side / long, top);
      if (s <= last * 1.05) break;
      last = s;
      const l = await go(s, side > RULES.piece ? busiest(best, RULES.piece / s, w, h) : whole);
      if (!best) {
        best = l;
        continue;
      }
      const fill = l.score && best.score ? filled(best, l) : 1;
      tried.at(-1).push(+fill.toFixed(2));
      // petals can pass for stitches from far away, so a closer look that still reads well and fills the same
      // thread wins
      if (l.score >= best.score * (fill >= RULES.fill ? RULES.finer : 1.6)) best = l;
    }
  for (let i = 0; i < 3 && best.score; i++) {
    const s = clamp((best.s * want) / best.w, low, top);
    if (best.box === whole && Math.abs(Math.log(s / best.s)) < 0.12) break;
    const l = await go(s);
    if (want === RULES.want) {
      const most = Math.max(...seen.map((v) => v.score));
      const good = [...seen.filter((v) => v.score >= 0.7 * most), best].filter((v) => split(v, l));
      if (good.length) {
        // back to the look that saw them whole and is nearest to the smaller size, and on from there
        want = RULES.wantAlone;
        const off = (v) => Math.abs(Math.log(v.w / want));
        best = good.reduce((p, q) => (off(q) < off(p) ? q : p));
        i--;
        continue;
      }
    }
    if (best.box === whole && l.score < best.score * 0.7) break;
    best = l;
  }
  // nothing readable at any size: judge the closest look at the whole photo
  if (!best.score) best = wide;
  if (best.box !== whole) best = await go(best.s);
  const { s, a } = best;
  const ms = marks(a.o, a.H, a.W, thr).map((m) => ({
    x: m.x / s,
    y: m.y / s,
    t: m.t,
    L: m.L / s,
    w: m.w / s,
    p: m.p,
  }));
  return { marks: ms, scale: s, o: a.o, H: a.H, W: a.W, tried, want };
}
// What the second, closer count should know about the first one.
export const closer = (r) => ({ from: r.width ? (r.scale * r.want) / r.width : 0, want: r.want });

// ---- colour ----
// sRGB 0..255 to CIE Lab, where equal steps look equally different
export function lab(r, g, b) {
  const f = (v) => {
    v /= 255;
    return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92;
  };
  const R = f(r);
  const G = f(g);
  const B = f(b);
  const q = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  const x = q((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = q(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = q((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
// light and shade count for less than hue
export const unlike = (a, b) => Math.hypot((a[0] - b[0]) * 0.6, a[1] - b[1], a[2] - b[2]);
// How sharp the edges of the threads are, for their size: the biggest change of brightness within a fifth of
// a thread, as a share of the whole change from thread to cloth. About 0.5 in a clear photo, under 0.3 when
// the camera moved or was out of focus.
export function sharpness(ms, px, w, h) {
  const light = (x, y) => {
    x = clamp(x, 0, w - 1.001);
    y = clamp(y, 0, h - 1.001);
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = x - i;
    const v = y - j;
    const k = (j * w + i) * 4;
    const g = (q) => 0.3 * px[q] + 0.59 * px[q + 1] + 0.11 * px[q + 2];
    return (g(k) * (1 - u) + g(k + 4) * u) * (1 - v) + (g(k + w * 4) * (1 - u) + g(k + w * 4 + 4) * u) * v;
  };
  const all = [];
  const step = Math.max(1, Math.floor(ms.length / 150));
  for (let q = 0; q < ms.length; q += step) {
    const m = ms[q];
    const c = Math.cos(m.t);
    const s = Math.sin(m.t);
    const line = [];
    for (let i = -11; i <= 11; i++) {
      let v = 0;
      for (let j = -3; j <= 3; j++)
        v += light(
          m.x + c * j * 0.04 * m.L - s * i * 0.1 * m.w,
          m.y + s * j * 0.04 * m.L + c * i * 0.1 * m.w,
        );
      line.push(v / 7);
    }
    let most = 0;
    for (let i = 2; i < line.length; i++) most = Math.max(most, Math.abs(line[i] - line[i - 2]));
    const range = Math.max(...line) - Math.min(...line);
    if (range > 6) all.push(most / range);
  }
  return all.length < RULES.minMarks ? 1 : median(all);
}
// How wide the crispest edges in the picture are, in its own pixels: about 2 in focus, 4 and more when the
// camera was out of focus. sharpness() measures against the size of the marks, and that fails when a blur
// melts several stitches into one big mark: the big mark then looks sharp enough. This one looks at the whole
// picture, tile by tile: the steepest step of brightness in a tile, as a share of all the change around it.
// The answer is the width of blur that gives such a step.
export function softness(px, w, h) {
  const T = 12;
  const X = Math.floor((w - 4) / T);
  const Y = Math.floor((h - 4) / T);
  if (X < 3 || Y < 3) return 0;
  const lo = new Float32Array(X * Y).fill(1e9);
  const hi = new Float32Array(X * Y).fill(-1e9);
  const most = new Float32Array(X * Y);
  const three = () => [0, 1, 2].map(() => new Float32Array(w));
  const line = new Float32Array(w);
  const flat = three();
  const g = three();
  const light = (y) => {
    const f = flat[y % 3];
    for (let x = 0, k = y * w * 4; x < w; x++, k += 4)
      line[x] = 0.3 * px[k] + 0.59 * px[k + 1] + 0.11 * px[k + 2];
    for (let x = 1; x < w - 1; x++) f[x] = line[x - 1] + 2 * line[x] + line[x + 1];
  };
  // the grain of the camera is not an edge
  const smooth = (y) => {
    const a = flat[(y - 1) % 3];
    const b = flat[y % 3];
    const c = flat[(y + 1) % 3];
    const f = g[y % 3];
    for (let x = 1; x < w - 1; x++) f[x] = (a[x] + 2 * b[x] + c[x]) / 16;
  };
  light(0);
  light(1);
  light(2);
  smooth(1);
  light(3);
  smooth(2);
  for (let y = 2; y < 2 + Y * T; y++) {
    light(y + 2 < h ? y + 2 : h - 1);
    smooth(y + 1);
    const a = g[(y - 1) % 3];
    const b = g[y % 3];
    const c = g[(y + 1) % 3];
    const row = Math.floor((y - 2) / T) * X;
    for (let q = 0, x = 2; q < X; q++) {
      const k = row + q;
      let l = lo[k];
      let u = hi[k];
      let m = most[k];
      for (let i = 0; i < T; i++, x++) {
        const v = b[x];
        const dx = b[x + 1] - b[x - 1];
        const dy = c[x] - a[x];
        const d = dx * dx + dy * dy;
        if (v < l) l = v;
        if (v > u) u = v;
        if (d > m) m = d;
      }
      lo[k] = l;
      hi[k] = u;
      most[k] = m;
    }
  }
  const all = [];
  for (let y = 0; y < Y; y++)
    for (let x = 0; x < X; x++) {
      let a = 1e9;
      let b = -1e9;
      for (let j = Math.max(0, y - 1); j <= Math.min(Y - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(X - 1, x + 1); i++) {
          const k = j * X + i;
          if (lo[k] < a) a = lo[k];
          if (hi[k] > b) b = hi[k];
        }
      if (b - a > 40) all.push(Math.sqrt(most[y * X + x]) / 2 / (b - a));
    }
  return all.length < 12 ? 0 : 0.4 / all.sort((a, b) => a - b)[Math.floor(all.length * 0.95)];
}
// Gives every mark its colour, finds the cloth's colour and leaves out marks that are only bare cloth between
// two motifs, or the weave itself.
// px: photo pixels (RGBA, w x h). r: what measure() returned.
export function tint(r, px, w, h) {
  const { o, H, W, scale: s } = r;
  const n = H * W;
  const at = (x, y) => {
    const k = (clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1)) * 4;
    return [px[k], px[k + 1], px[k + 2]];
  };
  const mid = (a) => lab(...[0, 1, 2].map((c) => median(a.map((v) => v[c]))));
  r.sharp = sharpness(r.marks, px, w, h);
  r.soft = softness(px, w, h);
  r.pic = { px, w, h };
  for (const m of r.marks) {
    const c = Math.cos(m.t);
    const q = Math.sin(m.t);
    const a = [];
    for (let i = -3; i <= 3; i++)
      for (const v of [-0.15, 0.15])
        a.push(at(m.x + c * i * 0.1 * m.L - q * v * m.w, m.y + q * i * 0.1 * m.L + c * v * m.w));
    m.c = mid(a);
  }
  const bare = [];
  const step = Math.max(1, Math.round(Math.sqrt(n / 6000)));
  for (let y = 0; y < H; y += step)
    for (let x = 0; x < W; x += step)
      if (o[5 * n + y * W + x] < 0.12) bare.push(at(((x + 0.5) * 2) / s, ((y + 0.5) * 2) / s));
  // one cloth, one thread: something twice as thick is a finger or a sequin
  if (r.marks.length >= RULES.minMarks) {
    const w = median(r.marks.map((m) => m.w));
    r.marks = r.marks.filter((m) => m.w < 2.1 * w && m.w > 0.42 * w);
  }
  if (bare.length < 40 || r.marks.length < RULES.minMarks) return r;
  // how different the clearest quarter of the marks is
  r.cloth = mid(bare);
  const far = r.marks.map((m) => unlike(m.c, r.cloth));
  const top = [...far].sort((a, b) => b - a)[Math.floor(far.length * 0.25)];
  if (top > 26) {
    const cut = Math.min(14, top * 0.35);
    r.dropped = r.marks.filter((_, i) => far[i] < cut).length;
    r.marks = r.marks.filter((_, i) => far[i] >= cut);
  }
  // the pattern printed or traced on the cloth, a stain, a fold in shadow: a darker shade of the cloth itself
  if (RULES.stain && Math.hypot(r.cloth[1], r.cloth[2]) > 25 && r.marks.length >= RULES.minMarks) {
    const d = r.marks.map((m) => shadeOf(m.c, r.cloth));
    const clear = [...d].sort((a, b) => b - a)[Math.floor(d.length * 0.25)];
    const cut = Math.min(RULES.stain, clear * 0.35);
    const same = r.marks.filter((m, i) => d[i] < cut && m.c[0] < r.cloth[0] - 4);
    const ink = same.filter((m) => m.p < RULES.stainSure);
    // thread can have a shade of the cloth's colour too, but then the network is sure of many of its marks.
    // On print it is sure of almost none
    if (
      clear > 40 &&
      same.length >= RULES.minMarks &&
      ink.length > (1 - RULES.stainFew) * same.length &&
      ink.length <= RULES.stainMost * r.marks.length
    ) {
      const out = new Set(ink);
      r.stain = out.size;
      r.dropped = (r.dropped || 0) + out.size;
      r.marks = r.marks.filter((m) => !out.has(m));
      // then it is not thread without a mark either
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          if (
            o[5 * n + y * W + x] > 0.1 &&
            shadeOf(lab(...at(((x + 0.5) * 2) / s, ((y + 0.5) * 2) / s)), r.cloth) < cut
          )
            o[5 * n + y * W + x] = 0;
      // and the second count leaves it out as well
      for (const m of ink) {
        const c = Math.cos(m.t);
        const q = Math.sin(m.t);
        const R = (m.L + m.w) / 2;
        for (
          let y = Math.max(0, Math.floor(((m.y - R) * s) / 2));
          y <= Math.min(H - 1, Math.ceil(((m.y + R) * s) / 2));
          y++
        )
          for (
            let x = Math.max(0, Math.floor(((m.x - R) * s) / 2));
            x <= Math.min(W - 1, Math.ceil(((m.x + R) * s) / 2));
            x++
          ) {
            const dx = ((x + 0.5) * 2) / s - m.x;
            const dy = ((y + 0.5) * 2) / s - m.y;
            if (Math.abs(dx * c + dy * q) <= R && Math.abs(-dx * q + dy * c) <= 0.75 * m.w)
              o[6 * n + y * W + x] = 0;
          }
      }
    }
  }
  return r;
}
// How far a colour is from being the cloth itself, only darker: 0 for a shadow on it, 40 and more for thread
// of another colour. Not darker than half, because near black all colours are alike and black thread is
// thread.
export function shadeOf(c, cloth) {
  const u = [(cloth[0] + 16) * 0.6, cloth[1], cloth[2]];
  const v = [(c[0] + 16) * 0.6, c[1], c[2]];
  const k = clamp((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2), 0.5, 1.1);
  return Math.hypot(v[0] - k * u[0], v[1] - k * u[1], v[2] - k * u[2]);
}

// ---- which marks belong to one flower ----
const ends = (m, f = 0.5) => {
  const c = Math.cos(m.t) * m.L * f;
  const s = Math.sin(m.t) * m.L * f;
  return [m.x - c, m.y - s, m.x + c, m.y + s];
};
// Stitches of one colour that touch are one flower, and two flowers whose tips touch are still two.
// First every place on the photo goes to its nearest stitch, if thread covers it or it lies right beside the
// stitch; places of one colour that border each other are joined. Then the width of that shape is measured
// everywhere, it is flooded from its widest places outwards, and two parts stay separate if they only meet
// where it is less than a third as wide as the smaller of them.
// Parts whose stitches all point at one and the same place are pieces of one wheel.
// thread: the network's own map of where thread covers the cloth, {data (0 to 255), W, H, s}, from
// count(photo, {maps: true}). It closes the gaps that missed stitches leave.
export function flowers(ms, thread = null, hue = 22) {
  const n = ms.length;
  if (!n) return [];
  const tree = () => {
    const up = [];
    const root = (i) => {
      while (up[i] !== i) {
        up[i] = up[up[i]];
        i = up[i];
      }
      return i;
    };
    return { up, root };
  };
  const w = median(ms.map((m) => m.w));
  const wide = Math.max(...ms.map((m) => m.w));
  const R = thread ? 2.2 : RULES.fillIn;
  const line = ms.map((m) => ends(m));
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1e9;
  let y1 = -1e9;
  for (const [a, b, d, e] of line) {
    x0 = Math.min(x0, a, d);
    x1 = Math.max(x1, a, d);
    y0 = Math.min(y0, b, e);
    y1 = Math.max(y1, b, e);
  }
  const pad = (R + 0.5) * wide;
  x0 -= pad;
  y0 -= pad;
  x1 += pad;
  y1 += pad;
  const c = Math.max(w / 2.5, Math.sqrt(((x1 - x0) * (y1 - y0)) / 1.5e6));
  const W = Math.ceil((x1 - x0) / c) + 1;
  const H = Math.ceil((y1 - y0) / c) + 1;
  const own = new Int32Array(W * H).fill(-1);
  const far = new Float32Array(W * H).fill(1e9);
  const covered = (x, y) => {
    const i = Math.floor(x * thread.s);
    const j = Math.floor(y * thread.s);
    return i >= 0 && j >= 0 && i < thread.W && j < thread.H && thread.data[j * thread.W + i] > 127;
  };
  ms.forEach((m, q) => {
    const [a, b, d, e] = line[q];
    const vx = d - a;
    const vy = e - b;
    const vv = vx * vx + vy * vy || 1;
    const g = RULES.fillIn * m.w;
    const r = R * m.w;
    for (
      let y = Math.max(0, Math.floor((Math.min(b, e) - r - y0) / c));
      y <= Math.min(H - 1, Math.ceil((Math.max(b, e) + r - y0) / c));
      y++
    )
      for (
        let x = Math.max(0, Math.floor((Math.min(a, d) - r - x0) / c));
        x <= Math.min(W - 1, Math.ceil((Math.max(a, d) + r - x0) / c));
        x++
      ) {
        const px = x0 + x * c;
        const py = y0 + y * c;
        const u = clamp(((px - a) * vx + (py - b) * vy) / vv, 0, 1);
        const v = Math.hypot(px - a - u * vx, py - b - u * vy);
        const k = y * W + x;
        if (v < far[k] && (v < g || (thread && v < r && covered(px, py)))) {
          far[k] = v;
          own[k] = q;
        }
      }
  });
  const one = tree();
  ms.forEach((_, i) => one.up.push(i));
  const join = (i, j) => {
    const a = one.root(i);
    const b = one.root(j);
    if (a !== b && (!ms[i].c || !ms[j].c || unlike(ms[i].c, ms[j].c) < hue)) one.up[a] = b;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      const q = own[k];
      if (q < 0) continue;
      if (x + 1 < W && own[k + 1] >= 0 && own[k + 1] !== q) join(q, own[k + 1]);
      if (y + 1 < H && own[k + W] >= 0 && own[k + W] !== q) join(q, own[k + W]);
    }
  // distance to the edge of the shape: 3 for a step across, 4 for a step cornerwise
  const kin = own.map((q) => (q < 0 ? -1 : one.root(q)));
  const D = new Int32Array(W * H);
  const low = (k, j, v) => {
    const d = (kin[j] === kin[k] ? D[j] : 0) + v;
    if (d < D[k]) D[k] = d;
  };
  for (let k = 0; k < D.length; k++) if (kin[k] >= 0) D[k] = 1e8;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (!D[k]) continue;
      if (!x || !y || x === W - 1 || y === H - 1) {
        D[k] = 3;
        continue;
      }
      low(k, k - 1, 3);
      low(k, k - W, 3);
      low(k, k - W - 1, 4);
      low(k, k - W + 1, 4);
    }
  for (let y = H - 2; y > 0; y--)
    for (let x = W - 2; x > 0; x--) {
      const k = y * W + x;
      if (D[k]) {
        low(k, k + 1, 3);
        low(k, k + W, 3);
        low(k, k + W + 1, 4);
        low(k, k + W - 1, 4);
      }
    }
  const order = [];
  for (let k = 0; k < D.length; k++) if (D[k]) order.push(k);
  order.sort((a, b) => D[b] - D[a] || a - b);
  const part = new Int32Array(W * H).fill(-1);
  const bit = tree();
  const { up, root } = bit;
  const peak = [];
  const meet = new Map();
  const near = [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1];
  for (const k of order) {
    const r = [];
    for (const v of near) {
      const j = k + v;
      if (j >= 0 && j < part.length && part[j] >= 0 && kin[j] === kin[k]) {
        const q = root(part[j]);
        if (!r.includes(q)) r.push(q);
      }
    }
    if (!r.length) {
      part[k] = up.length;
      up.push(up.length);
      peak.push(D[k]);
      continue;
    }
    r.sort((a, b) => peak[b] - peak[a]);
    const a = r[0];
    for (const b of r.slice(1)) {
      if (D[k] >= RULES.neck * peak[b]) up[b] = a;
      else {
        const q = a < b ? a + "," + b : b + "," + a;
        if (!meet.has(q)) meet.set(q, { a, b, d: D[k], x: k % W, y: Math.floor(k / W), kin: kin[k] });
      }
    }
    part[k] = a;
  }
  const joints = [...meet.values()];
  const hub = (3 * w) / c;
  // three or more parts meeting in one place are the petals of one flower
  for (const q of joints) {
    const who = new Set(
      joints
        .filter(
          (v) =>
            v.kin === q.kin && Math.hypot(v.x - q.x, v.y - q.y) < hub && v.d > q.d * 0.5 && q.d > v.d * 0.5,
        )
        .flatMap((v) => [root(v.a), root(v.b)]),
    );
    if (who.size > 2) {
      const [f, ...rest] = who;
      for (const v of rest) up[root(v)] = root(f);
    }
  }
  const at = ms.map((m) => part[Math.round((m.y - y0) / c) * W + Math.round((m.x - x0) / c)]);
  // a piece too small to be a flower goes to the neighbour it touches most
  for (;;) {
    const size = new Map();
    const most = new Map();
    at.forEach((v) => size.set(root(v), (size.get(root(v)) || 0) + 1));
    at.forEach((v, i) => {
      const q = one.root(i);
      most.set(q, Math.max(most.get(q) || 0, size.get(root(v))));
    });
    const bad = joints
      .map((q) => ({ d: q.d, kin: q.kin, a: root(q.a), b: root(q.b) }))
      .filter(
        (q) =>
          q.a !== q.b &&
          Math.min(size.get(q.a) || 0, size.get(q.b) || 0) < Math.max(12, most.get(q.kin) * 0.2),
      )
      .sort((a, b) => b.d - a.d)[0];
    if (!bad) break;
    up[bad.a] = bad.b;
  }
  const out = new Map();
  at.forEach((v, i) => {
    const r = root(v);
    out.has(r) ? out.get(r).push(i) : out.set(r, [i]);
  });
  const hubs = [...out].map(([r, idx]) => ({ r, h: hubOf(idx.map((i) => ms[i])) })).filter((q) => q.h);
  // two halves of one wheel, with a gap where stitches were missed
  for (const [i, a] of hubs.entries())
    for (const b of hubs.slice(i + 1))
      if (a.r !== b.r && Math.hypot(a.h.x - b.h.x, a.h.y - b.h.y) < 4 * w) {
        const old = b.r;
        out.get(a.r).push(...out.get(old));
        out.delete(old);
        for (const q of hubs) if (q.r === old) q.r = a.r;
      }
  return [...out.values()]
    .map((idx) => ({
      idx,
      x: mean(idx.map((i) => ms[i].x)),
      y: mean(idx.map((i) => ms[i].y)),
      n: idx.length,
    }))
    .sort((a, b) => b.n - a.n);
}
// The flower she most likely meant: not a scrap at the edge, and the nearest to the middle of the photo.
// The place that all these stitches point at, if there is one: they must fan out over about 60 degrees or
// more, and miss it by little.
export function hubOf(ms) {
  const n = ms.length;
  if (n < 5) return null;
  let a = 0;
  let b = 0;
  let c = 0;
  let p = 0;
  let q = 0;
  const line = ms.map((m) => {
    const nx = -Math.sin(m.t);
    const ny = Math.cos(m.t);
    const d = nx * m.x + ny * m.y;
    a += nx * nx;
    b += nx * ny;
    c += ny * ny;
    p += nx * d;
    q += ny * d;
    return [nx, ny, d];
  });
  const det = a * c - b * b;
  const least = (n - Math.sqrt(Math.max(0, n * n - 4 * det))) / 2;
  if (least < 0.08 * n) return null;
  const x = (c * p - b * q) / det;
  const y = (a * q - b * p) / det;
  const w = median(ms.map((m) => m.w));
  return median(line.map(([nx, ny, d]) => Math.abs(nx * x + ny * y - d))) < 1.3 * w &&
    ms.filter((m) => {
      const r = Math.hypot(m.x - x, m.y - y);
      return r > 0.3 * m.L && r < 1.6 * m.L;
    }).length >
      0.8 * n
    ? { x, y }
    : null;
}
export function middleFlower(groups, w, h) {
  const far = (g) => Math.hypot(g.x - w / 2, g.y - h / 2);
  const most = groups[0]?.n || 0;
  return (
    groups.filter((g) => g.n >= Math.max(RULES.minMarks, most * 0.35)).sort((a, b) => far(a) - far(b))[0] ||
    null
  );
}
// Stitches that do not touch each other: the back of the cloth, or running stitch. No flower can be picked
// out there, so she draws around it. In photos of the front at least two stitches in three are in a group of
// five or more, on the back at most one in three.
export const apart = (groups) => {
  const sum = (list) => list.reduce((s, g) => s + g.n, 0);
  const all = sum(groups);
  const most = groups[0]?.n || 0;
  const grouped = sum(groups.filter((g) => g.n >= RULES.minMarks));
  return all >= RULES.minMarks && ((most < 12 && most * 2 < all) || grouped * 2 < all);
};
// chosen: indices of ms. Every place belongs to the nearest stitch, up to a little beyond its edge.
export function regionOf(ms, chosen, w, h) {
  const cell = Math.max(2, median(ms.map((m) => m.w)) / 2.5);
  const W = Math.ceil(w / cell);
  const H = Math.ceil(h / cell);
  const best = new Float32Array(W * H).fill(1e9);
  const data = new Uint8Array(W * H);
  const mine = new Set(chosen);
  ms.forEach((m, i) => {
    const [a, b, c, d] = ends(m);
    const g = m.w * 1.8;
    const vx = c - a;
    const vy = d - b;
    const vv = vx * vx + vy * vy || 1;
    const on = mine.has(i) ? 1 : 0;
    for (
      let y = Math.max(0, Math.floor((Math.min(b, d) - g) / cell));
      y <= Math.min(H - 1, Math.floor((Math.max(b, d) + g) / cell));
      y++
    )
      for (
        let x = Math.max(0, Math.floor((Math.min(a, c) - g) / cell));
        x <= Math.min(W - 1, Math.floor((Math.max(a, c) + g) / cell));
        x++
      ) {
        const px = (x + 0.5) * cell;
        const py = (y + 0.5) * cell;
        const u = clamp(((px - a) * vx + (py - b) * vy) / vv, 0, 1);
        const e = Math.hypot(px - a - u * vx, py - b - u * vy);
        if (e < g && e < best[y * W + x]) {
          best[y * W + x] = e;
          data[y * W + x] = on;
        }
      }
  });
  return { cell, W, H, data };
}
// filled row by row between the places where her line crosses the row, which gives the same as asking
// inside() for every cell
export function regionFrom(poly, w, h) {
  const cell = Math.max(2, Math.max(w, h) / 420);
  const W = Math.ceil(w / cell);
  const H = Math.ceil(h / cell);
  const data = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) * cell;
    const cut = [];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [a, b] = poly[i];
      const [c, d] = poly[j];
      if (b > v !== d > v) cut.push(((c - a) * (v - b)) / (d - b) + a);
    }
    cut.sort((a, b) => a - b);
    for (let x = 0, k = 0; x < W && cut.length; x++) {
      const u = (x + 0.5) * cell;
      while (k < cut.length && cut[k] <= u) k++;
      if ((cut.length - k) % 2) data[y * W + x] = 1;
    }
  }
  return { cell, W, H, data, drawn: true };
}
// two parts of one flower, chosen one after the other
export function join(a, b) {
  const data = Uint8Array.from(a.data);
  for (let y = 0; y < a.H; y++)
    for (let x = 0; x < a.W; x++)
      if (!data[y * a.W + x] && within(b, (x + 0.5) * a.cell, (y + 0.5) * a.cell)) data[y * a.W + x] = 1;
  return { ...a, data };
}
// Sewn with two or three strands, one stitch shows as two or three lines side by side. Then n neighbours
// become one mark. Only marks with a row are joined: the row says which lines are neighbours. Ordinary
// stitches have none and stay as they are.
export function bundle(marks, n) {
  const out = [];
  for (let a = 0, b; a < marks.length; a = b) {
    b = a + 1;
    if (n < 2 || marks[a].row == null) {
      out.push(marks[a]);
      continue;
    }
    while (b < marks.length && marks[b].row === marks[a].row) b++;
    const many = b - a;
    const k = Math.max(1, Math.round(many / n));
    for (let i = 0; i < k; i++) {
      const g = marks.slice(a + Math.round((i * many) / k), a + Math.round(((i + 1) * many) / k));
      const c = mean(g.map((m) => Math.cos(2 * m.t)));
      const s = mean(g.map((m) => Math.sin(2 * m.t)));
      const of = (v) => mean(g.map((m) => m[v]));
      out.push({
        ...g[0],
        x: of("x"),
        y: of("y"),
        t: (Math.atan2(s, c) / 2 + Math.PI) % Math.PI,
        L: of("L"),
        w: g.length * of("w"),
        p: of("p"),
      });
    }
  }
  return out;
}
// The thread reader gives every mark its row. For long threads side by side that the first counter marked,
// the rows are found here: marks that stand together form one, walked from an outer mark on to the nearest
// one left.
export function lined(marks) {
  if (marks.some((m) => m.row != null) || median(marks.map((m) => m.L / m.w)) < RULES.side) return marks;
  const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const reach = 3 * median(marks.map((a) => Math.min(...marks.map((b) => (b === a ? Infinity : far(a, b))))));
  const left = new Set(marks);
  const out = [];
  for (let row = -1; left.size; row--) {
    const [one] = left;
    const group = [one];
    left.delete(one);
    for (let i = 0; i < group.length; i++)
      for (const m of left)
        if (far(group[i], m) <= reach) {
          left.delete(m);
          group.push(m);
        }
    const middle = { x: mean(group.map((m) => m.x)), y: mean(group.map((m) => m.y)) };
    let at = group.reduce((a, b) => (far(b, middle) > far(a, middle) ? b : a));
    for (;;) {
      group.splice(group.indexOf(at), 1);
      out.push({ ...at, row });
      if (!group.length) break;
      at = group.reduce((a, b) => (far(b, at) < far(a, at) ? b : a));
    }
  }
  return out;
}
export const within = (g, x, y) => {
  const a = Math.floor(x / g.cell);
  const b = Math.floor(y / g.cell);
  return a >= 0 && b >= 0 && a < g.W && b < g.H && g.data[b * g.W + a] === 1;
};
export function boxOf(g) {
  let x0 = 1e9;
  let y0 = 1e9;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < g.H; y++)
    for (let x = 0; x < g.W; x++)
      if (g.data[y * g.W + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0
    ? null
    : { x: x0 * g.cell, y: y0 * g.cell, w: (x1 - x0 + 1) * g.cell, h: (y1 - y0 + 1) * g.cell };
}
export function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const half = (q) => {
    const h = [];
    for (const v of q) {
      while (
        h.length > 1 &&
        (h.at(-1)[0] - h.at(-2)[0]) * (v[1] - h.at(-2)[1]) -
          (h.at(-1)[1] - h.at(-2)[1]) * (v[0] - h.at(-2)[0]) <=
          0
      )
        h.pop();
      h.push(v);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half(p.reverse())];
}
export const outline = (ms, grow = 0.7) =>
  hull(
    ms.flatMap((m) => {
      const [a, b, c, d] = ends(m);
      const g = m.w * grow;
      return [
        [a - g, b - g],
        [a + g, b - g],
        [a - g, b + g],
        [a + g, b + g],
        [c - g, d - g],
        [c + g, d - g],
        [c - g, d + g],
        [c + g, d + g],
      ];
    }),
  );
export function inside(poly, x, y) {
  let k = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i];
    const [c, d] = poly[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) k = !k;
  }
  return k;
}

// ---- can this count be trusted? ----
// How much thread without any mark lies right beside the marked stitches, as a share of the two together. The
// network can only miss what it takes for thread: when it takes half a petal for cloth, nothing is missing by
// its own reckoning. So this goes by colour alone, from the marked stitches outwards, over everything that
// looks like them and not like the cloth. Inside a line she drew it stays inside. (A real photo of fine satin
// stitch showed the need: marks on half a petal, and a price.)
export function unmarked(r, ms, box, region) {
  if (!r.pic || ms.length < RULES.minMarks) return 0;
  const { px, w, h } = r.pic;
  const g = Math.max(2, median(ms.map((m) => m.w)), Math.sqrt((w * h) / 60000));
  const W = Math.ceil(w / g);
  const H = Math.ceil(h / g);
  const n = W * H;
  const col = new Array(n);
  const on = new Int32Array(n).fill(-1);
  const step = Math.max(1, Math.floor(g / 4));
  const mine = new Set(ms);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      let a = 0;
      let b = 0;
      let c = 0;
      let k = 0;
      for (let y = Math.floor(j * g); y < Math.min(h, (j + 1) * g); y += step)
        for (let x = Math.floor(i * g); x < Math.min(w, (i + 1) * g); x += step) {
          const q = (y * w + x) * 4;
          a += px[q];
          b += px[q + 1];
          c += px[q + 2];
          k++;
        }
      col[j * W + i] = lab(a / k, b / k, c / k);
    }
  // the cells under a mark, and their colour
  const src = r.marks.map((m, k) => {
    const C = Math.cos(m.t);
    const S = Math.sin(m.t);
    const L = m.L / 2 + g / 2;
    const A = m.w / 2 + 0.6 * g;
    const R = L + A;
    const sum = [0, 0, 0];
    let c = 0;
    for (let j = Math.max(0, Math.floor((m.y - R) / g)); j <= Math.min(H - 1, Math.floor((m.y + R) / g)); j++)
      for (
        let i = Math.max(0, Math.floor((m.x - R) / g));
        i <= Math.min(W - 1, Math.floor((m.x + R) / g));
        i++
      ) {
        const dx = (i + 0.5) * g - m.x;
        const dy = (j + 0.5) * g - m.y;
        const al = Math.abs(dx * C + dy * S);
        const ac = Math.abs(-dx * S + dy * C);
        if (al > L || ac > A) continue;
        const q = j * W + i;
        if (on[q] < 0 || mine.has(m)) on[q] = k;
        if (ac <= m.w / 2 && al <= m.L / 2) {
          for (let v = 0; v < 3; v++) sum[v] += col[q][v];
          c++;
        }
      }
    return c ? sum.map((v) => v / c) : m.c;
  });
  const some = src.filter((_, k) => k % Math.ceil(src.length / 24) === 0);
  const rest = [];
  for (let q = 0; q < n; q++) if (on[q] < 0 && some.every((c) => unlike(col[q], c) > 14)) rest.push(col[q]);
  // no cloth to be seen that looks different from the thread
  if (rest.length < Math.max(30, 0.05 * n)) return 0;
  const cloth = [0, 1, 2].map((v) => median(rest.map((c) => c[v])));
  const tone = [0, 1, 2].map((v) => median(src.filter((_, k) => mine.has(r.marks[k])).map((c) => c[v])));
  // thread in nearly the cloth's own colour can't be told from it this way, and then this says nothing.
  // Inside her own line a little cloth is enough to compare with.
  if (
    unlike(tone, cloth) < 25 ||
    (!region?.drawn && (rest.length < 0.15 * n || (r.cloth && unlike(tone, r.cloth) < 18)))
  )
    return 0;
  const line = [];
  const seen = new Uint8Array(n);
  let own = 0;
  let bare = 0;
  for (let q = 0; q < n; q++)
    if (on[q] >= 0 && mine.has(r.marks[on[q]])) {
      own++;
      line.push([q, on[q]]);
    }
  for (let a = 0; a < line.length; a++) {
    const [q, k] = line[a];
    const x = q % W;
    const y = (q - x) / W;
    for (const [i, j] of [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1],
    ]) {
      const e = j * W + i;
      if (i < 0 || j < 0 || i >= W || j >= H || seen[e] || on[e] >= 0) continue;
      if (region?.drawn && !within(region, (i + 0.5) * g + box.x, (j + 0.5) * g + box.y)) continue;
      const d = unlike(col[e], src[k]);
      if (d < 18 && unlike(col[e], cloth) > 1.5 * d) {
        seen[e] = 1;
        bare++;
        line.push([e, k]);
      }
    }
  }
  return own ? bare / (bare + own) : 0;
}
// r: what measure() returned; box: where that picture sits in the photo; region: the chosen flower (null =
// whole photo)
export function judge(r, box, region) {
  const { o, H, W, scale: s } = r;
  const n = H * W;
  const ok = region ? (x, y) => within(region, x, y) : () => true;
  const ms = r.marks.filter((m) => ok(m.x + box.x, m.y + box.y));
  let second = 0;
  let thread = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      if (o[6 * n + k] < 1e-4 && o[5 * n + k] < 0.5) continue;
      if (!ok(((x + 0.5) * 2) / s + box.x, ((y + 0.5) * 2) / s + box.y)) continue;
      second += o[6 * n + k];
      if (o[5 * n + k] > 0.5) thread += 4 / (s * s);
    }
  const count = ms.length;
  const sure = mean(ms.map((m) => m.p));
  const slim = median(ms.map((m) => m.L / m.w));
  const agree = count && second ? Math.min(count, second) / Math.max(count, second) : 0;
  const cover = thread ? ms.reduce((a, m) => a + m.L * m.w * 0.8, 0) / thread : 0;
  const reach = count
    ? filled({ s, a: r }, { m: ms, s: 1, box: { x: 0, y: 0, w: (2 * W) / s, h: (2 * H) / s } }, (x, y) =>
        ok(x + box.x, y + box.y),
      )
    : 0;
  const width = median(ms.map((m) => m.w)) * s;
  const soft = r.soft > (RULES.softFor * width) / s ? r.soft : 0;
  const hazy = soft > RULES.softAsk;
  const blur = s <= 1 && r.soft > 0 && r.soft < RULES.crisp ? RULES.blurCrisp : RULES.blur;
  const bare = unmarked(r, ms, box, region);
  let flag = "ok";
  if (count < RULES.minMarks && second < RULES.minMarks)
    flag = thread / ((W * H * 4) / (s * s)) > 0.12 ? "tight" : "none";
  else if (width && width < RULES.thin && s > 0.95) flag = "far";
  else if (soft > RULES.soft || (r.sharp < blur && (sure < RULES.blurSure || agree < RULES.tightAgree)))
    flag = "blur";
  else if (
    sure < RULES.tightSure ||
    agree < RULES.tightAgree ||
    cover < RULES.tightCover ||
    reach < RULES.tightReach ||
    bare > RULES.tightBare ||
    slim > RULES.slim
  )
    flag = "tight";
  else if (
    agree < RULES.askAgree ||
    sure < RULES.askSure ||
    r.sharp < RULES.askSharp ||
    reach < RULES.askReach ||
    bare > RULES.askBare ||
    slim > RULES.askSlim ||
    hazy ||
    r.stain
  )
    flag = "check";
  return {
    marks: ms,
    count,
    second: Math.round(second),
    sure: +sure.toFixed(3),
    agree: +agree.toFixed(3),
    cover: +cover.toFixed(2),
    reach: +reach.toFixed(3),
    bare: +bare.toFixed(3),
    slim: +slim.toFixed(1),
    width: +width.toFixed(1),
    sharp: +(r.sharp ?? 1).toFixed(3),
    soft: +(r.soft ?? 0).toFixed(2),
    hazy,
    flag,
  };
}
