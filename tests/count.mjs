// The app's own counter against drawn photos whose true count is known (make them with model/photos.py).
//    node tests/count.mjs [model.onnx] [how many]     prints the misses and writes data/photos/result-<model>.json
//    ONLY=wheels,daisy RULES='{"want":14}' TAG=_a node tests/count.mjs      only some patterns, with other limits, under another name
//    JOBS=3 taskpolicy -b nice node tests/count.mjs      slower, but this MacBook stays cool
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { fork } from "child_process";
import os from "os";
// PHOTOS=data/fresh counts another set
const me = fileURLToPath(import.meta.url);
const root = path.join(path.dirname(me), "..");
const dir = path.resolve(process.env.PHOTOS || path.join(root, "data/photos"));
if (process.env.PART) {
  const { open, count, raw, tell } = await import("./lib/engine.mjs");
  Object.assign((await import("../engine/count.js")).RULES, JSON.parse(process.env.RULES || "{}"));
  const see = await open(process.argv[2]);
  const list = JSON.parse(process.env.PART);
  for (const r of list) {
    const { w, h, px } = raw(path.join(dir, String(r.k).padStart(3, "0") + ".raw"));
    const t = performance.now();
    const j = await count(see, px, w, h);
    await tell({
      ...r,
      count: j.count,
      second: j.second,
      sure: j.sure,
      agree: j.agree,
      cover: j.cover,
      reach: j.reach,
      bare: j.bare,
      width: j.width,
      sharp: j.sharp,
      soft: j.soft,
      flag: j.flag,
      scale: +j.scale.toFixed(3),
      looks: j.tried.length,
      tried: j.tried,
      ms: Math.round(performance.now() - t),
    });
  }
  process.exit(0);
}
const model = path.resolve(process.argv[2] || path.join(root, "engine/model/counter.onnx"));
const all = JSON.parse(fs.readFileSync(path.join(dir, "truth.json")))
  .filter((r) => !process.env.ONLY || process.env.ONLY.split(",").includes(r.layout))
  .slice(0, +process.argv[3] || 1e9);
const n = +process.env.JOBS || Math.max(2, os.cpus().length - 2);
const out = [];
await Promise.all(
  Array.from(
    { length: n },
    (_, i) =>
      new Promise((yes, no) => {
        const c = fork(me, [model], {
          env: { ...process.env, PART: JSON.stringify(all.filter((_, k) => k % n === i)) },
        });
        c.on("message", (m) => out.push(m));
        c.on("exit", (code) => (code ? no(new Error("a worker stopped")) : yes()));
      }),
  ),
);
out.sort((a, b) => a.k - b.k);
fs.writeFileSync(
  path.join(dir, `result-${path.basename(model, ".onnx")}${process.env.TAG || ""}.json`),
  JSON.stringify(out),
);
report(out);
export function report(out) {
  const miss = (r) => Math.abs(r.count - r.true) / Math.max(1, r.true);
  const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
  const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  const pc = (v) => (100 * v).toFixed(1) + "%";
  const ok = (r) => ["ok", "check"].includes(r.flag);
  for (const kind of ["good", "blur", "satin", "far"]) {
    const a = out.filter((r) => r.kind === kind);
    const b = a.filter(ok);
    console.log(
      `${kind.padEnd(6)} ${a.length} photos: a price for ${b.length}, refused ${a.length - b.length}${
        a.length > b.length
          ? " (" +
            ["blur", "tight", "far", "none"]
              .map((f) => [a.filter((r) => r.flag === f).length, f])
              .filter(([n]) => n)
              .map(([n, f]) => n + " " + f)
              .join(", ") +
            ")"
          : ""
      }. Average miss when it gives one ${pc(mean(b.map(miss)))}, middle ${pc(mid(b.map(miss)))}, worse than 25% in ${b.filter((r) => miss(r) > 0.25).length}`,
    );
  }
  const lay = [...new Set(out.map((r) => r.layout))].sort();
  for (const l of lay) {
    const a = out.filter((r) => r.layout === l && r.kind === "good");
    const b = a.filter(ok);
    if (a.length)
      console.log(
        `   ${l.padEnd(8)} a price for ${b.length} of ${a.length}, average miss ${pc(mean(b.map(miss)))}, counted ${b.reduce((s, r) => s + r.count, 0)} of ${b.reduce((s, r) => s + r.true, 0)}, worse than 25% in ${b.filter((r) => miss(r) > 0.25).length}`,
      );
  }
  const g = out.filter((r) => r.kind === "good" && ok(r));
  const sure = g.filter((r) => r.flag === "ok");
  const chk = g.filter((r) => r.flag === "check");
  console.log(
    `good photos it calls sure: ${sure.length}, average miss ${pc(mean(sure.map(miss)))}. Asks her to check: ${chk.length}, average miss ${pc(mean(chk.map(miss)))}. Total ${g.reduce((s, r) => s + r.count, 0)} of ${g.reduce((s, r) => s + r.true, 0)}. ${Math.round(mean(out.map((r) => r.ms)))} ms a photo on one core`,
  );
}
