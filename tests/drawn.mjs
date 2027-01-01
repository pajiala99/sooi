// Ordinary flowers must not get worse because the thread reader exists. Every test photo gets a line drawn
// around its middle flower, a little outside it as a finger would, and is counted with the main network alone
// and then the app's way, with engine/ridges.js as well.
//    PHOTOS=data/fresh3 node tests/drawn.mjs [how many] [first]       JOBS=2 at a time, so the Mac stays cool
// The main network's answers are kept in first.json: delete that file after changing the main model. FIRST=1
// only makes that file.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { fork } from "child_process";
const me = fileURLToPath(import.meta.url);
const root = path.join(path.dirname(me), "..");
const dir = path.resolve(root, process.env.PHOTOS || "data/photos");
const JOBS = Math.max(1, +process.env.JOBS || 2);
const num = (k) => String(k).padStart(3, "0");
const kept = path.join(dir, "first.json");
const had = fs.existsSync(kept) ? JSON.parse(fs.readFileSync(kept)) : [];
if (process.env.PART) {
  const { open, count, raw, rules, reader, side, tell } = await import("./lib/engine.mjs");
  const { around } = await import("../engine/counter.js");
  const read = await reader();
  let see = null;
  for (const r of JSON.parse(process.env.PART)) {
    const { w, h, px } = raw(path.join(dir, num(r.k) + ".raw"));
    let f = had.find((q) => q.k === r.k);
    let region;
    let part;
    let x;
    let y;
    let W;
    let H;
    const cut = (ring) => {
      region = rules.regionFrom(ring, w, h);
      const b = around(rules.boxOf(region), { width: w, height: h });
      x = Math.floor(b.x);
      y = Math.floor(b.y);
      W = Math.min(w - x, Math.ceil(b.w));
      H = Math.min(h - y, Math.ceil(b.h));
      part = new Uint8ClampedArray(W * H * 4);
      for (let j = 0; j < H; j++)
        part.set(px.subarray(((j + y) * w + x) * 4, ((j + y) * w + x + W) * 4), j * W * 4);
    };
    if (!f) {
      see ||= await open();
      const all = await count(see, px, w, h);
      const g = rules.middleFlower(rules.flowers(all.all, all.thread), w, h);
      if (!g) f = { k: r.k, none: true };
      else {
        const p = [];
        for (const i of g.idx) {
          const m = all.all[i];
          const c = Math.cos(m.t);
          const s = Math.sin(m.t);
          const a = m.L / 2 + 4;
          const b = m.w / 2 + 4;
          for (const [u, v] of [
            [a, b],
            [a, -b],
            [-a, b],
            [-a, -b],
          ])
            p.push([m.x + u * c - v * s, m.y + u * s + v * c]);
        }
        const o = rules.hull(p);
        const cx = o.reduce((q, v) => q + v[0], 0) / o.length;
        const cy = o.reduce((q, v) => q + v[1], 0) / o.length;
        const ring = o.map(([a, b]) => [
          +(cx + (a - cx) * 1.05).toFixed(2),
          +(cy + (b - cy) * 1.05).toFixed(2),
        ]);
        cut(ring);
        const n = await count(see, part, W, H, {
          region,
          box: { x, y },
          from: all.width ? (all.scale * rules.RULES.want) / all.width : 0,
        });
        f = {
          k: r.k,
          ring,
          one: {
            count: n.count,
            second: n.second,
            flag: n.flag,
            sure: n.sure,
            agree: n.agree,
            width: n.width,
            scale: n.scale,
            marks: n.marks.map((m) => ({
              x: +m.x.toFixed(1),
              y: +m.y.toFixed(1),
              t: +m.t.toFixed(3),
              L: +m.L.toFixed(1),
              w: +m.w.toFixed(2),
              p: +m.p.toFixed(2),
            })),
          },
        };
      }
    }
    if (f.none || process.env.FIRST) {
      await tell({ first: f, row: { ...r, none: !!f.none } });
      continue;
    }
    if (!part) cut(f.ring);
    const one = f.one;
    const off = ["blur", "far"].includes(one.flag);
    const q = off
      ? null
      : await side.ridges(part, W, H, region, (one.width ? one.width / one.scale : 10) / 1.3, read, { x, y });
    const two = off ? one : side.settle(one, q);
    await tell({
      first: f,
      row: {
        ...r,
        one: one.count,
        flag: one.flag,
        two: two.count,
        flag2: two.flag,
        rows: !!two.rows,
        len: one.marks.map((m) => m.L / m.w).sort((a, b) => a - b)[one.count >> 1] || 0,
        big: !!q?.big,
        q: q &&
          !q.big && {
            n: q.count,
            second: q.second,
            third: q.third,
            long: q.long,
            score: q.score,
            looks: q.looks,
          },
      },
    });
  }
  process.exit(0);
}
const T = JSON.parse(fs.readFileSync(path.join(dir, "truth.json")))
  .filter((r) => r.kind !== "blur" && r.kind !== "far")
  .slice(+process.argv[3] || 0, (+process.argv[3] || 0) + (+process.argv[2] || 1e9));
const out = [];
const first = [];
await Promise.all(
  Array.from(
    { length: JOBS },
    (_, i) =>
      new Promise((yes, no) => {
        const c = fork(me, [], {
          env: { ...process.env, PART: JSON.stringify(T.filter((_, k) => k % JOBS === i)) },
        });
        c.on("message", (m) => {
          out.push(m.row);
          first.push(m.first);
        });
        c.on("exit", (code) => (code ? no(new Error("a worker stopped")) : yes()));
      }),
  ),
);
const all = new Map([...had, ...first].map((f) => [f.k, f]));
if (all.size > had.length)
  fs.writeFileSync(kept, JSON.stringify([...all.values()].sort((a, b) => a.k - b.k)));
if (process.env.FIRST) {
  console.log(`${all.size} photos kept in first.json`);
  process.exit(0);
}
out.sort((a, b) => a.k - b.k);
fs.writeFileSync(path.join(dir, `drawn${process.env.TAG || ""}.json`), JSON.stringify(out));
const ok = (f) => ["ok", "check"].includes(f);
const was = out.filter((r) => ok(r.flag));
console.log(
  `${out.length} photos, ${was.length} got a count from the main network. With the thread reader: ${was.filter((r) => r.rows).length} taken over by it, ${was.filter((r) => !ok(r.flag2)).length} now refused, ${was.filter((r) => !r.rows && ok(r.flag2)).length} unchanged. Of ${out.length - was.length} refused before, ${out.filter((r) => !ok(r.flag) && r.rows).length} now get a count`,
);
for (const r of out.filter((r) => r.rows || (ok(r.flag) && !ok(r.flag2))))
  console.log(
    `   photo ${r.k} ${r.kind} ${r.layout}: ${r.one} ${r.flag} becomes ${r.two} ${r.flag2}, ${r.q ? `threads look ${r.q.long.toFixed(1)} long, score ${r.q.score.toFixed(2)}` : "far more than one petal"}`,
  );
