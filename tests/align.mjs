// Made-up cloths with known answers: does the alignment find the movement, are the new stitches told from the
// old, and is each one seen at the right moment?
// The looks are put together the way engine/video.js does it: five early, twelve between, five late. node
// tests/align.mjs
import { align, moveMark, join, newStitches, everyNew, appeared, move } from "../engine/align.js";
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.283 * rnd());
function flower(cx, cy, k, w = 22) {
  const st = [];
  for (let q = 0; q < 4; q++) {
    const a = (Math.PI / 2) * q + k;
    const d = [Math.cos(a), Math.sin(a)];
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const r = 66 + i * 25;
        st.push({
          x: cx + d[0] * r - d[1] * s * 36,
          y: cy + d[1] * r + d[0] * s * 36,
          t: a + s * 0.82,
          L: 84,
          w,
          p: 0.6,
        });
      }
  }
  return st;
}
const jitter = (ms, e, lose, extra) => {
  const out = ms
    .filter(() => rnd() > lose)
    .map((m) => ({
      ...m,
      x: m.x + gauss() * e,
      y: m.y + gauss() * e,
      t: m.t + gauss() * 0.05,
      L: m.L * (1 + gauss() * 0.07),
    }));
  for (let i = 0; i < extra; i++)
    out.push({ x: rnd() * 1200, y: rnd() * 900, t: rnd() * 3.14, L: 60 + rnd() * 40, w: 22, p: 0.4 });
  return out;
};
let ok = 0;
let all = 0;
let worst = 0;
let right = 0;
let wrong = [];
let pace = [];
for (let n = 0; n < 60; n++) {
  const lattice = n % 3 === 0;
  const cloth = lattice
    ? [flower(320, 300, 0), flower(760, 300, 0), flower(320, 700, 0)].flat()
    : flower(600, 450, rnd() * 0.6);
  const N = cloth.length;
  const fresh = 1 + Math.floor(rnd() * 8);
  const old = cloth.slice(0, N - fresh);
  const ang = gauss() * 0.08;
  const s = 1 + gauss() * 0.03;
  const T = { a: s * Math.cos(ang), b: s * Math.sin(ang), x: gauss() * 35, y: gauss() * 35 };
  const inv = (() => {
    const d = T.a * T.a + T.b * T.b;
    const a = T.a / d;
    const b = -T.b / d;
    return { a, b, x: -(a * T.x - b * T.y), y: -(b * T.x + a * T.y) };
  })();
  const looksA = [];
  const looksB = [];
  const best = jitter(cloth, 1.2, 0.04, 1);
  const seesOf = (list) => (x, y) =>
    list.some((m) => {
      const c = Math.cos(m.t);
      const q = Math.sin(m.t);
      const u = (x - m.x) * c + (y - m.y) * q;
      const v = -(x - m.x) * q + (y - m.y) * c;
      return Math.abs(u) < m.L / 2 && Math.abs(v) < m.w / 2;
    })
      ? "thread"
      : "cloth";
  // the new stitches come one after another
  const there = (t) =>
    cloth.slice(0, N - fresh + Array.from({ length: fresh }, (_, i) => born(i)).filter((v) => v <= t).length);
  const born = (i) => 4 + (52 * (i + 0.5)) / fresh;
  const mid = [];
  const look = (t, first) => {
    const now = there(t);
    if (first) return { t, marks: best, sees: seesOf(now) };
    const a = jitter(now, 1.5, 0.12, 2).map((m) => moveMark(inv, m));
    const R = align(a, best, 1200);
    all++;
    if (!R) return null;
    const e = Math.max(
      ...[
        [200, 200],
        [1000, 700],
      ].map(([x, y]) => Math.hypot(...move(R, ...move(inv, x, y)).map((v, i) => v - [x, y][i]))),
    );
    worst = Math.max(worst, e);
    if (e < 11) ok++;
    return { t, marks: a.map((m) => moveMark(R, m)), sees: seesOf(now) };
  };
  for (let k = 0; k < 5; k++) {
    looksA.push(look(0.5 + k * 0.5));
    looksB.push(look(57.5 + k * 0.5, !k));
  }
  for (let k = 0; k < 12; k++) mid.push(look(5 + k * 4.5));
  const A = looksA.filter(Boolean);
  const B = looksB.filter(Boolean);
  const looks = [...A, ...mid.filter(Boolean), ...B];
  const late = join(B);
  newStitches(join(A), late, A, B);
  const mine = everyNew(late, looks);
  const when = mine
    .map((m) => appeared(m, looks))
    .filter(Boolean)
    .map((w) => (w[0] + w[1]) / 2);
  if (mine.length === fresh) right++;
  else wrong.push([fresh, mine.length]);
  if (fresh >= 3 && when.length > 1)
    pace.push(Math.abs((when.length - 1) / (Math.max(...when) - Math.min(...when)) / (fresh / 52) - 1));
}
console.log(
  `movement found within half a thread: ${ok} of ${all}, furthest off ${worst.toFixed(1)} px. New stitches exactly right: ${right} of 60. Others (true, found): ${JSON.stringify(wrong)}. Speed from their moments, three or more new stitches: ${((100 * pace.reduce((a, v) => a + v, 0)) / pace.length).toFixed(1)}% off on average, worst ${(100 * Math.max(...pace)).toFixed(0)}%, ${pace.length} cloths`,
);
if (ok / all < 0.97 || right < 54) process.exit(1);
