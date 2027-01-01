// Threads that lie side by side, on drawn shapes whose number of threads is known (made with
// model/petals.py), counted the way the app does it when she draws around a part:
// the main network first, then the thread reader (engine/ridges.js and its small network), then the rule that
// says which one to believe.
//    node tests/ridges.mjs [data/petals2]       prints the misses and writes rows.json next to the photos. About three minutes the first time, one after that
// The main network's answers are kept in main.json: delete that file after changing the main model. Two jobs
// at a time, so the Mac stays cool (JOBS=6 is faster).
// ROWSNET=model/out/new.onnx tries another small network, ROWS='{"trust":0.5}' other limits, TAG=_new writes
// to another file.
import fs from "fs";
import path from "path";
import { fork } from "child_process";
import { fileURLToPath } from "url";
const me = fileURLToPath(import.meta.url);
const root = path.join(path.dirname(me), "..");
const dir = path.resolve(process.argv[2] || path.join(root, "data/petals2"));
const T = JSON.parse(fs.readFileSync(path.join(dir, "truth.json")));
const num = (k) => String(k).padStart(3, "0");
const JOBS = Math.max(1, +process.env.JOBS || 2);
const kept = path.join(dir, "main.json");
const had = fs.existsSync(kept) ? JSON.parse(fs.readFileSync(kept)) : [];
if (process.env.PART) {
  const { open, count, raw, rules, reader, side, tell } = await import("./lib/engine.mjs");
  const { around } = await import("../engine/counter.js");
  const read = await reader();
  let see = null;
  for (const r of T.filter((_, i) => i % JOBS === +process.env.PART - 1)) {
    const { w, h, px } = raw(`${dir}/${num(r.k)}.raw`);
    const region = rules.regionFrom(r.ring, w, h);
    const b = around(rules.boxOf(region), { width: w, height: h });
    const x = Math.floor(b.x);
    const y = Math.floor(b.y);
    const W = Math.min(w - x, Math.ceil(b.w));
    const H = Math.min(h - y, Math.ceil(b.h));
    const part = new Uint8ClampedArray(W * H * 4);
    for (let j = 0; j < H; j++)
      part.set(px.subarray(((j + y) * w + x) * 4, ((j + y) * w + x + W) * 4), j * W * 4);
    let j = had.find((q) => q.k === r.k);
    if (!j) {
      see ||= await open();
      const all = await count(see, px, w, h);
      const one = await count(see, part, W, H, {
        region,
        box: { x, y },
        from: all.width ? (all.scale * rules.RULES.want) / all.width : 0,
      });
      j = {
        k: r.k,
        count: one.count,
        second: one.second,
        flag: one.flag,
        sure: one.sure,
        agree: one.agree,
        width: one.width,
        scale: one.scale,
        marks: one.marks.map((m) => ({
          x: +m.x.toFixed(1),
          y: +m.y.toFixed(1),
          t: +m.t.toFixed(3),
          L: +m.L.toFixed(1),
          w: +m.w.toFixed(2),
          p: +m.p.toFixed(2),
        })),
      };
    }
    const t0 = performance.now();
    const q = ["blur", "far"].includes(j.flag)
      ? null
      : await side.ridges(part, W, H, region, (j.width ? j.width / j.scale : 10) / 1.3, read, { x, y });
    const app = side.settle(j, q);
    const L = r.lab.map((l) => l[3]).sort((a, c) => a - c)[r.lab.length >> 1];
    const gap = r.gap || spacing(r.lab);
    await tell({
      main: j,
      row: {
        k: r.k,
        shape: r.shape,
        true: r.true,
        clear: r.clear,
        long: L / gap,
        gap,
        net: j.count,
        flag: j.flag,
        slim: j.marks.map((m) => m.L / m.w).sort((a, c) => a - c)[j.marks.length >> 1] || 0,
        app: app.count,
        flag2: app.flag,
        rows: !!app.rows,
        ms: Math.round(performance.now() - t0),
        q: q && !q.big && { n: q.count, score: q.score, long: q.long, gap: q.gap, looks: q.looks },
      },
    });
  }
  process.exit(0);
}
// how far apart neighbouring threads lie, straight across
function spacing(lab) {
  const c = [];
  for (const [i, [x, y, t, L]] of lab.entries()) {
    let best = 1e9;
    for (const [j, [u, v, s, M]] of lab.entries())
      if (i !== j && Math.abs(Math.sin(t - s)) < 0.35) {
        const a = Math.abs((u - x) * Math.cos(t) + (v - y) * Math.sin(t));
        const d = Math.abs(-(u - x) * Math.sin(t) + (v - y) * Math.cos(t));
        if (a < 0.5 * Math.max(L, M) && d > 0.5 && d < best) best = d;
      }
    if (best < 1e9) c.push(best);
  }
  return c.sort((a, b) => a - b)[c.length >> 1] || 8;
}
const out = [];
const main = [];
await Promise.all(
  Array.from(
    { length: JOBS },
    (_, i) =>
      new Promise((yes, no) => {
        const c = fork(me, process.argv.slice(2), { env: { ...process.env, PART: String(i + 1) } });
        c.on("message", (m) => {
          out.push(m.row);
          main.push(m.main);
        });
        c.on("exit", (code) => (code ? no(new Error("a worker stopped")) : yes()));
      }),
  ),
);
out.sort((a, b) => a.k - b.k);
fs.writeFileSync(path.join(dir, `rows${process.env.TAG || ""}.json`), JSON.stringify(out));
if (main.length > had.length) fs.writeFileSync(kept, JSON.stringify(main.sort((a, b) => a.k - b.k)));
const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? NaN;
const pc = (v) => (100 * v).toFixed(1).padStart(5) + "%";
const ok = (f) => ["ok", "check"].includes(f);
const eye = out.filter((r) => r.clear > 0.09);
const blind = out.filter((r) => r.clear <= 0.09);
const miss = (n, r) => Math.abs(n / r.true - 1);
const say = (name, a, n, flag) => {
  const p = a.filter((r) => ok(r[flag])).map((r) => miss(r[n], r));
  return `${name}: a price for ${String(p.length).padStart(3)} of ${a.length}, ${pc(mean(p))} off, middle ${pc(mid(p))}, ${String(p.filter((v) => v > 0.25).length).padStart(2)} more than a quarter wrong`;
};
console.log(
  `${out.length} shapes, ${eye.length} of them countable by eye\n${say("main network alone    ", eye, "net", "flag")}\n${say("with the thread reader", eye, "app", "flag2")}\n${say("   not countable, main", blind, "net", "flag")}\n${say("   not countable, both", blind, "app", "flag2")}`,
);
console.log(
  "What each counter finds, whether it is shown or not, by true length of the threads in spacings:",
);
for (const [a, b] of [
  [0, 8],
  [8, 12],
  [12, 18],
  [18, 99],
  [12, 99],
]) {
  const g = eye.filter((r) => r.long >= a && r.long < b);
  const v = g.filter((r) => r.q);
  if (g.length)
    console.log(
      `   ${String(a).padStart(2)} to ${b}: ${String(g.length).padStart(3)} shapes, main ${pc(mean(g.map((r) => miss(r.net, r))))} off, reader ${pc(mean(v.map((r) => miss(r.q.n, r))))}, shown by the app: ${g.filter((r) => ok(r.flag2)).length}, of them read thread by thread ${g.filter((r) => r.rows).length}`,
    );
}
const taken = eye.filter((r) => r.rows);
console.log(
  say("read thread by thread ", taken, "app", "flag2") +
    `. The reader takes ${Math.round(mean(out.filter((r) => r.q).map((r) => r.ms)))} ms on average, at most ${Math.max(...out.map((r) => r.ms))}`,
);
