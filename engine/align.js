// Lays one look at the cloth over another, using nothing but the stitches themselves, then tells old stitches
// from new ones.
// Pure sums, no page code: tests/align.mjs runs it on made-up cloths with known answers.
import { median, turn, unlike } from "./count.js";
// a turn between two lines, -90 to 90 degrees
const PI = Math.PI;
const signed = (a) => ((((a + PI / 2) % PI) + PI) % PI) - PI / 2;
export const move = (T, x, y) => [T.a * x - T.b * y + T.x, T.b * x + T.a * y + T.y];
export const back = (T, x, y) => {
  const s = T.a * T.a + T.b * T.b;
  const u = x - T.x;
  const v = y - T.y;
  return [(T.a * u + T.b * v) / s, (T.a * v - T.b * u) / s];
};
export const moveMark = (T, m) => {
  const [x, y] = move(T, m.x, m.y);
  const s = Math.hypot(T.a, T.b);
  return { ...m, x, y, t: m.t + Math.atan2(T.b, T.a), L: m.L * s, w: m.w * s };
};
export const SAME = { a: 1, b: 0, x: 0, y: 0 };
// the same answer every time
let seed = 1;
const rand = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const gridOf = (ms, cell) => {
  const g = new Map();
  ms.forEach((m, i) => {
    const k = Math.floor(m.y / cell) * 65536 + Math.floor(m.x / cell);
    g.has(k) ? g.get(k).push(i) : g.set(k, [i]);
  });
  return {
    g,
    cell,
    near(x, y) {
      const X = Math.floor(x / cell);
      const Y = Math.floor(y / cell);
      const r = [];
      for (let b = -1; b <= 1; b++)
        for (let a = -1; a <= 1; a++) {
          const q = g.get((Y + b) * 65536 + X + a);
          if (q) r.push(...q);
        }
      return r;
    },
  };
};
// the stitch in B lying where this one is, if there is one. f: how loose to be, 1 is about half a thread to
// the side. twin.off: how far off it was, 0 to f.
export function twin(m, B, grid, f = 1) {
  let best = -1;
  let d0 = 1e9;
  const c = Math.cos(m.t);
  const s = Math.sin(m.t);
  for (const j of grid.near(m.x, m.y)) {
    const q = B[j];
    const dx = q.x - m.x;
    const dy = q.y - m.y;
    const al = Math.abs(dx * c + dy * s) / (0.5 * Math.max(m.L, q.L));
    const ac = Math.abs(-dx * s + dy * c) / (0.62 * Math.min(m.w, q.w));
    const d = Math.hypot(al, ac);
    if (d < f && turn(m.t, q.t) < 0.42 && d < d0) {
      d0 = d;
      best = j;
    }
  }
  twin.off = d0;
  return best;
}

function fit(P, Q) {
  // the best turn, size and shift that carry points P onto Q
  const n = P.length;
  let px = 0;
  let py = 0;
  let qx = 0;
  let qy = 0;
  for (let i = 0; i < n; i++) {
    px += P[i][0] / n;
    py += P[i][1] / n;
    qx += Q[i][0] / n;
    qy += Q[i][1] / n;
  }
  let a = 0;
  let b = 0;
  let d = 0;
  for (let i = 0; i < n; i++) {
    const u = P[i][0] - px;
    const v = P[i][1] - py;
    const r = Q[i][0] - qx;
    const s = Q[i][1] - qy;
    a += u * r + v * s;
    b += u * s - v * r;
    d += u * u + v * v;
  }
  if (!d) return { ...SAME, x: qx - px, y: qy - py };
  a /= d;
  b /= d;
  return { a, b, x: qx - (a * px - b * py), y: qy - (b * px + a * py) };
}
// Finds T so that move(T, A) lies on B. Evenly spaced stitches also match when everything is one stitch off,
// so what counts is how closely they lie on each other, not only how many do; of two equally good answers the
// one with less movement wins.
export function align(A, B, size = 1000) {
  if (A.length < 5 || B.length < 5) return null;
  seed = 1;
  const L = median(B.map((m) => m.L));
  const w = median(B.map((m) => m.w));
  const grid = gridOf(B, Math.max(L, 3 * w));
  const some = A.length > 70 ? Array.from({ length: 70 }, () => A[Math.floor(rand() * A.length)]) : A;
  const most = Math.min(some.length, (some.length * B.length) / A.length) || 1;
  const score = (T, f) => {
    let n = 0;
    for (const m of some) if (twin(moveMark(T, m), B, grid, f) >= 0) n += 1 - 0.8 * (twin.off / f) ** 2;
    return n / most - (0.12 * Math.hypot(...move(T, size / 2, size / 2).map((v) => v - size / 2))) / size;
  };
  const better = (T, f, loops) => {
    for (let k = 0; k < loops; k++) {
      const P = [];
      const Q = [];
      for (const m of A) {
        const j = twin(moveMark(T, m), B, grid, f);
        if (j >= 0) {
          P.push([m.x, m.y]);
          Q.push([B[j].x, B[j].y]);
        }
      }
      if (P.length < 4) return T;
      const N = fit(P, Q);
      const s = Math.hypot(N.a, N.b);
      if (s < 0.7 || s > 1.4) return T;
      T = N;
      f = Math.max(1, f * 0.8);
    }
    return T;
  };
  let list = [{ T: SAME, s: score(SAME, 1.4) }];
  for (let k = 0; k < 1400; k++) {
    const m = A[Math.floor(rand() * A.length)];
    const q = B[Math.floor(rand() * B.length)];
    const r = signed(q.t - m.t);
    if (Math.abs(r) > 0.5 || m.L / q.L < 0.6 || m.L / q.L > 1.65) continue;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const T = { a: c, b: s, x: q.x - (c * m.x - s * m.y), y: q.y - (s * m.x + c * m.y) };
    list.push({ T, s: score(T, 1.4) });
  }
  const ends = [
    [0, 0],
    [size, 0],
    [0, size],
    [size, size],
  ];
  const alike = (P, Q) =>
    ends.every(([x, y]) => {
      const a = move(P, x, y);
      const b = move(Q, x, y);
      return Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.7 * w;
    });
  const pick = [];
  for (const q of list.sort((p, q) => q.s - p.s)) {
    if (!pick.some((p) => alike(p.T, q.T))) pick.push(q);
    if (pick.length === 14) break;
  }
  list = pick
    .map(({ T }) => {
      const U = better(T, 1.8, 9);
      return { T: U, s: score(U, 1) };
    })
    .sort((p, q) => q.s - p.s);
  const T = list[0].T;
  let hits = 0;
  for (const m of A) if (twin(moveMark(T, m), B, grid, 1) >= 0) hits++;
  const share = hits / Math.min(A.length, B.length);
  return hits >= 5 && share >= 0.5 ? { ...T, hits, share } : null;
}

// Can this film be read at all? A film taken from too far, a blurred one or one cut together from several
// scenes still gives a few lines that seem to come and go.
// Two things tell it apart: Sooi would refuse its pictures as photos, and the lines of one picture hardly lie
// on those of the next.
// On 12 drawn sewing videos 5 to 25 pictures would pass as photos and nearly all lines met; on two real films
// from the web that show no clear stitches none passed, and 6 or 7 in 10 lines met.
export const readable = (looks) => {
  const share = looks.map((l) => l.T.share).filter((v) => v != null);
  return (
    looks.filter((l) => ["ok", "check"].includes(l.r.flag)).length >= 2 &&
    (!share.length || median(share) >= 0.7)
  );
};

// Joins several looks into one list of stitches. looks: [{marks (already moved), sees(x, y, m)}]. sees tells
// what that look shows at a place: "thread", "cloth" or "hidden".
// A stitch is kept when most of the looks that could see the place agree on it, and at least two do. A thread
// hanging loose moves from look to look, so it drops out.
// every mark of every look, each stitch once, with the looks that saw it (votes). Marks that two looks show
// side by side are two stitches, however close.
function gather(looks) {
  const all = looks.flatMap((l, k) => l.marks.map((m) => ({ ...m, k }))).sort((p, q) => q.p - p.p);
  const out = [];
  if (!all.length) return out;
  const cell = Math.max(median(all.map((m) => m.L)), 3 * median(all.map((m) => m.w)));
  const g = new Map();
  const key = (x, y) => Math.floor(y / cell) * 65536 + Math.floor(x / cell);
  const near = (x, y) => {
    const X = Math.floor(x / cell);
    const Y = Math.floor(y / cell);
    const r = [];
    for (let b = -1; b <= 1; b++)
      for (let a = -1; a <= 1; a++) r.push(...(g.get((Y + b) * 65536 + X + a) || []));
    return r;
  };
  for (const m of all) {
    const c = Math.cos(m.t);
    const s = Math.sin(m.t);
    let best = null;
    let d0 = 1;
    for (const q of near(m.x, m.y)) {
      if (q.votes.has(m.k)) continue;
      const dx = q.x - m.x;
      const dy = q.y - m.y;
      const d = Math.hypot(
        (dx * c + dy * s) / (0.5 * Math.max(m.L, q.L)),
        (-dx * s + dy * c) / (0.62 * Math.min(m.w, q.w)),
      );
      if (d < d0 && turn(m.t, q.t) < 0.42) {
        d0 = d;
        best = q;
      }
    }
    if (best) {
      best.votes.add(m.k);
      continue;
    }
    if (
      near(m.x, m.y).some((q) => {
        const a = Math.cos(q.t);
        const b = Math.sin(q.t);
        const dx = m.x - q.x;
        const dy = m.y - q.y;
        return Math.abs(dx * a + dy * b) < 0.3 * q.L && Math.abs(-dx * b + dy * a) < 0.5 * q.w;
      })
    )
      continue;
    const n = { ...m, votes: new Set([m.k]) };
    out.push(n);
    const k = key(m.x, m.y);
    g.has(k) ? g.get(k).push(n) : g.set(k, [n]);
  }
  // side by side in one look only: that was one stitch, marked twice
  for (let i = out.length - 1; i > 0; i--)
    for (const q of near(out[i].x, out[i].y)) {
      const m = out[i];
      const a = Math.cos(q.t);
      const b = Math.sin(q.t);
      const dx = m.x - q.x;
      const dy = m.y - q.y;
      if (
        q === m ||
        q.gone ||
        q.p < m.p ||
        turn(m.t, q.t) > 0.42 ||
        Math.abs(dx * a + dy * b) > 0.5 * q.L ||
        Math.abs(-dx * b + dy * a) > 0.75 * Math.min(q.w, m.w) ||
        [...m.votes].filter((k) => q.votes.has(k)).length > 1
      )
        continue;
      m.votes.forEach((k) => q.votes.add(k));
      m.gone = true;
      break;
    }
  return out.filter((m) => !m.gone);
}
export const join = (looks) =>
  gather(looks).filter((m) => {
    const could = looks.filter((l, k) => m.votes.has(k) || l.sees(m.x, m.y, m) !== "hidden").length;
    return m.votes.size >= Math.min(2, could) && m.votes.size >= could / 2;
  });
// The new stitches, by everything the video shows. late: what join() and newStitches() gave for the last
// pictures. looks: all pictures, in order of time.
// The working thread or a finger often lies over the newest stitches at the end, so a stitch counts when
// several pictures saw it on a place that was bare cloth before; the ones that only the last pictures show
// are added to these.
// The thread hanging from the needle can lie still long enough to pass for a stitch. But it is thinner and
// loose, so the network is far less sure of it than of the stitches around it: 0.54 of the usual where 291
// real new stitches in 46 drawn videos had 0.85 or more.
const SURE = 0.7;
export function everyNew(late, looks) {
  const lay = (ms) => gridOf(ms, Math.max(median(ms.map((m) => m.L)), 3 * median(ms.map((m) => m.w))) || 1);
  const old = late.filter((m) => !m.g && !m.lone);
  const G = lay(old);
  const taken = (m) =>
    G.near(m.x, m.y).some((j) => {
      const q = old[j];
      const a = Math.cos(q.t);
      const b = Math.sin(q.t);
      const dx = m.x - q.x;
      const dy = m.y - q.y;
      return Math.abs(dx * a + dy * b) < 0.5 * q.L && Math.abs(-dx * b + dy * a) < 0.62 * Math.min(q.w, m.w);
    });
  const seen = gather(looks).filter((m) => {
    if (m.votes.size < 2 || taken(m)) return false;
    const w = appeared(m, looks);
    if (!w) return false;
    let saw = 0;
    let could = 0;
    looks.forEach((l, k) => {
      if (l.t < w[1]) return;
      if (m.votes.has(k)) {
        saw++;
        could++;
      } else if (l.sees(m.x, m.y, m) === "thread") could++;
    });
    return saw >= 2 && saw >= could * 0.4;
  });
  const S = lay(seen);
  const usual = median(old.map((m) => m.p));
  return [
    ...seen.map((m) => ({ ...m, g: true })),
    ...late.filter((m) => m.g && twin(m, seen, S, 1.15) < 0),
  ].filter((m) => !(m.p < SURE * usual));
}

// early, late: what join() gave for the start and the end. before, after: the looks they came from. Marks in
// late get g = true when they are new.
export function newStitches(early, late, before, after = []) {
  const grid = early.length
    ? gridOf(early, Math.max(median(early.map((m) => m.L)), 3 * median(early.map((m) => m.w))))
    : null;
  let fresh = 0;
  let unsure = 0;
  for (const m of late) {
    m.g = false;
    if (grid && twin(m, early, grid, 1.15) >= 0) continue;
    const c = Math.cos(m.t) * m.L * 0.25;
    const s = Math.sin(m.t) * m.L * 0.25;
    const seen = before.flatMap((l) => [
      l.sees(m.x, m.y, m),
      l.sees(m.x - c, m.y - s, m),
      l.sees(m.x + c, m.y + s, m),
    ]);
    const cloth = seen.filter((v) => v === "cloth").length;
    const thread = seen.filter((v) => v === "thread").length;
    if (cloth > thread) {
      m.g = true;
      fresh++;
    } else if (!thread) {
      m.maybe = true;
      unsure++;
    }
  }
  // a stitch has cloth or other stitches on both sides; a line on a fingertip has skin
  for (const m of late)
    if (m.g) {
      const a = -Math.sin(m.t) * m.w * 1.25;
      const b = Math.cos(m.t) * m.w * 1.25;
      const skin = after.filter(
        (l) => l.sees(m.x + a, m.y + b, m) === "hidden" && l.sees(m.x - a, m.y - b, m) === "hidden",
      ).length;
      if (skin > after.length / 2) {
        m.g = false;
        m.lone = true;
        fresh--;
      }
    }
  // and it is the colour of thread seen elsewhere: at least two other stitches look like it
  for (const m of late)
    if (m.g && m.c && late.filter((q) => q !== m && q.c && unlike(q.c, m.c) < 18).length < 2) {
      m.g = false;
      m.lone = true;
      fresh--;
    }
  // nobody sews one stitch far away from all the others: that is a mark on a hand
  const L = late.length ? median(late.map((m) => m.L)) : 0;
  for (const m of late)
    if (m.g && !late.some((q) => q !== m && !(q.g && q.lone) && Math.hypot(q.x - m.x, q.y - m.y) < 1.3 * L)) {
      m.lone = true;
      m.g = false;
      fresh--;
    }
  return { fresh, unsure };
}

// When a new stitch appeared: [last look without it, first look with a stitch there]. Her hand covers the
// place while she makes the stitch, so a covered look counts as without it: the stitch is there when the hand
// is gone. looks are in order of time and have t, marks and sees().
// Thread without a stitch can be the working thread hanging over bare cloth, and a stitch without thread can
// be the needle, so neither says anything. As a finger may still fool one look, it takes the split that
// disagrees with the fewest looks, and the later one of two that are equally good, because a stitch does not
// go away again.
const found = (l, m) => {
  l.lay ||= gridOf(
    l.marks,
    Math.max(median(l.marks.map((q) => q.L)), 3 * median(l.marks.map((q) => q.w))) || 1,
  );
  return twin(m, l.marks, l.lay, 1.15) >= 0;
};
export function appeared(m, looks) {
  const c = Math.cos(m.t) * m.L * 0.28;
  const s = Math.sin(m.t) * m.L * 0.28;
  const v = looks
    .map((l, k) => {
      const q = [l.sees(m.x, m.y, m), l.sees(m.x - c, m.y - s, m), l.sees(m.x + c, m.y + s, m)];
      const n = (w) => q.filter((z) => z === w).length;
      return { k, is: n("cloth") >= 2 ? 0 : n("thread") >= 2 && found(l, m) ? 1 : -1 };
    })
    .filter((q) => q.is >= 0);
  let best = -1;
  let least = 1e9;
  let bad = v.filter((q) => q.is === 0).length;
  for (let i = 0; i < v.length; i++) {
    if (v[i].is === 1 && bad <= least && (i === 0 || v[i - 1].is === 0)) {
      least = bad;
      best = i;
    }
    bad += v[i].is === 1 ? 1 : -1;
  }
  return best > 0 ? [looks[v[best].k - 1].t, looks[v[best].k].t] : null;
}
