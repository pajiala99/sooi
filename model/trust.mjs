// The app's own thread reader over drawn shapes (petals.py), in all its sizes. The main network has counted
// them before (main.json, from tests/ridges.mjs): it gives the first guess of the spacing.
// Writes down what every look tells about itself and whether its count was right. trust.py fits the weights
// from it. JOBS=2 at a time, so the Mac stays cool
//    python3 petals.py out/trust 400 1000000 && node ../tests/ridges.mjs out/trust > /dev/null && node trust.mjs out/trust out/rows_b.onnx && python3 trust.py out/trust
import fs from "fs";
import path from "path";
import { fork } from "child_process";
import { fileURLToPath } from "url";
const me = fileURLToPath(import.meta.url);
const dir = path.resolve(process.argv[2]);
const T = JSON.parse(fs.readFileSync(dir + "/truth.json"));
const JOBS = Math.max(1, +process.env.JOBS || 2);
const main = new Map(JSON.parse(fs.readFileSync(dir + "/main.json")).map((j) => [j.k, j]));
if (process.env.PART) {
  const { raw, rules, reader, side, tell } = await import("../tests/lib/engine.mjs");
  const read = await reader(path.resolve(process.argv[3]));
  for (const r of T.filter((_, i) => i % JOBS === +process.env.PART - 1)) {
    const { w, h, px } = raw(`${dir}/${String(r.k).padStart(3, "0")}.raw`);
    const j = main.get(r.k);
    if (!j) continue;
    const q = await side.ridges(
      px,
      w,
      h,
      rules.regionFrom(r.ring, w, h),
      (j.width ? j.width / j.scale : 10) / 1.3,
      read,
      { x: 0, y: 0 },
    );
    const looks = q?.looks || [];
    await tell({
      k: r.k,
      shape: r.shape,
      true: r.true,
      clear: r.clear,
      looks: looks.map((l, i) => ({
        n: l.count,
        long: l.long,
        from: +l.from.toFixed(3),
        signs: side.signs(l, [looks[i - 1], looks[i + 1]].filter(Boolean)),
      })),
    });
  }
  process.exit(0);
}
const out = [];
const t0 = Date.now();
await Promise.all(
  Array.from(
    { length: JOBS },
    (_, i) =>
      new Promise((yes, no) => {
        const c = fork(me, process.argv.slice(2), { env: { ...process.env, PART: String(i + 1) } });
        c.on("message", (m) => out.push(m));
        c.on("exit", (code) => (code ? no(new Error("a worker stopped")) : yes()));
      }),
  ),
);
fs.writeFileSync(`${dir}/looks${process.env.TAG || ""}.json`, JSON.stringify(out.sort((a, b) => a.k - b.k)));
console.log(
  `${out.length} shapes, ${out.reduce((s, r) => s + r.looks.length, 0)} looks, ${Math.round((Date.now() - t0) / 1000)} s`,
);
