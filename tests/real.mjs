// The app's own counter on real photos: five places on one shawl against marks made by eye, and 11 pictures
// it must refuse. Five of those are real photos (packed stitches twice, people sewing twice, a whole shawl
// from too far away); the other six are print, stripes, wood grain, plain weave, a screen and number
// displays.
//    node tests/real.mjs [model.onnx]        about half a minute
// The counter was built while looking at these five places, so this is a check that nothing broke, not a fair
// test of accuracy.
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { fork, execFileSync } from "child_process";
const me = fileURLToPath(import.meta.url);
const root = path.join(path.dirname(me), "..");
const real = path.join(root, "data/real");
const dir = path.join(root, "data/raw");
const eye = JSON.parse(fs.readFileSync(path.join(real, "eye.json")));
const JOBS = [
  ["W2win", "W2"],
  ["F1", "F1"],
  ["F2", "F2"],
  ["F3", "F3"],
  ["F4", "F4"],
  ["tight", null],
  ["needle", null],
  ["wide", null],
];
// the same four photos as the app shows them: the flower in the middle, picked out by itself and counted
// again from closer
for (const f of ["F1", "F2", "F3", "F4"]) JOBS.push([f, "middle"]);
const PICS = [real, path.join(real, "refuse")].flatMap((d) =>
  fs
    .readdirSync(d)
    .filter((f) => /\.(jpg|png)$/.test(f))
    .map((f) => path.join(d, f)),
);
// How many lines lie on a stitch marked by eye, each stitch used once: its middle no further along the line
// than the line's end, and no more than three quarters of a thread to the side. A line gives its stitch up if
// it can take another, so this is the largest number of pairs there is.
function pairs(lines, stitches) {
  const near = lines.map((m) => {
    const [c, s] = [Math.cos(m.t), Math.sin(m.t)];
    return stitches.flatMap(([x, y], j) => {
      const [u, v] = [x - m.x, y - m.y];
      return Math.hypot((u * c + v * s) / (0.5 * m.L), (v * c - u * s) / (0.75 * m.w)) <= 1 ? [j] : [];
    });
  });
  const taken = new Map();
  const find = (i, seen) =>
    near[i].some((j) => {
      if (seen.has(j)) return false;
      seen.add(j);
      if (taken.has(j) && !find(taken.get(j), seen)) return false;
      taken.set(j, i);
      return true;
    });
  lines.forEach((_, i) => find(i, new Set()));
  return taken.size;
}
const pixels = (f) => path.join(dir, path.basename(f).replace(/\.\w+$/, ".raw"));
// photos that must never get a price: too far, too blurred, or not embroidery
for (const f of PICS.map((f) => path.basename(f)).sort())
  if (f.startsWith("no-")) JOBS.push([f.replace(/\.\w+$/, ""), null]);
if (process.env.PART) {
  const { open, count, flower, raw, tell } = await import("./lib/engine.mjs");
  const see = await open(process.argv[2]);
  for (const [f, k] of JSON.parse(process.env.PART)) {
    const { w, h, px } = raw(path.join(dir, f + ".raw"));
    const t = performance.now();
    const r =
      (k && k !== "middle") || f === "wide" ? await count(see, px, w, h) : await flower(see, px, w, h);
    const p = k && eye[k];
    const q = p?.sequin;
    const mine =
      p &&
      r.marks.filter(
        (m) =>
          p.boxes.some(([a, b, c, d]) => m.x >= a && m.x <= c && m.y >= b && m.y <= d) &&
          Math.hypot(m.x - q[0], m.y - q[1]) > q[2],
      );
    await tell({
      f,
      middle: k === "middle" ? eye[f].marks.length : 0,
      eye: p ? p.marks.length : null,
      mine: mine ? mine.length : null,
      hits: mine ? pairs(mine, p.marks) : null,
      ...(process.env.SAVE && {
        marks: r.marks.map((m) => [m.x, m.y, m.t, m.L, m.w, m.p].map((v) => +v.toFixed(3))),
      }),
      all: r.count,
      second: r.second,
      flag: r.flag,
      sure: r.sure,
      agree: r.agree,
      cover: r.cover,
      reach: r.reach,
      bare: r.bare,
      width: r.width,
      sharp: r.sharp,
      soft: r.soft,
      scale: +r.scale.toFixed(2),
      tried: r.tried.map((v) => v.join(" ")),
      ms: Math.round(performance.now() - t),
    });
  }
  process.exit(0);
}
// the photos as plain pixels. Needs OpenCV: pip install opencv-python-headless
const need = PICS.filter((f) => !fs.existsSync(pixels(f)));
if (need.length)
  execFileSync(process.env.PYTHON || "python3", [path.join(root, "tests/lib/raw.py"), dir, ...need], {
    stdio: "inherit",
  });
const model = path.resolve(process.argv[2] || path.join(root, "engine/model/counter.onnx"));
const out = [];
const n = 4;
await Promise.all(
  Array.from(
    { length: n },
    (_, i) =>
      new Promise((yes, no) => {
        const c = fork(me, [model], {
          env: { ...process.env, PART: JSON.stringify(JOBS.filter((_, k) => k % n === i)) },
        });
        c.on("message", (m) => out.push(m));
        c.on("exit", (x) => (x ? no(new Error("stopped")) : yes()));
      }),
  ),
);
if (out.length !== JOBS.length) throw new Error(`${JOBS.length - out.length} pictures did not come back`);
// SAVE=file.json keeps every mark, to draw them over the photo
if (process.env.SAVE) fs.writeFileSync(process.env.SAVE, JSON.stringify(out));
const place = (r) => JOBS.findIndex((j) => j[0] === r.f && (j[1] === "middle") === !!r.middle);
out.sort((a, b) => place(a) - place(b));
const no = out.filter((r) => ["tight", "needle"].includes(r.f) || r.f.startsWith("no-"));
const priced = no.filter((r) => ["ok", "check"].includes(r.flag));
for (const r of out)
  console.log(
    `${r.f.padEnd(12)} ${r.eye ? `by eye ${r.eye}, Sooi ${r.mine} (${(100 * (r.mine / r.eye - 1)).toFixed(0)}%)` : r.middle ? `middle flower by eye ${r.middle}, Sooi ${r.all} (${(100 * (r.all / r.middle - 1)).toFixed(0)}%)` : `whole photo ${r.all}`}  ${r.flag}  second ${r.second} sure ${r.sure} agree ${r.agree} cover ${r.cover} reach ${r.reach} bare ${r.bare} width ${r.width} sharp ${r.sharp} soft ${r.soft} scale ${r.scale}  ${r.ms} ms${process.argv.includes("--tried") ? "\n   " + r.tried.join(" | ") : ""}`,
  );
const e = out.filter((r) => r.eye);
console.log(
  `five places: ${e.reduce((s, r) => s + r.mine, 0)} of ${e.reduce((s, r) => s + r.eye, 0)}, average miss ${((100 * e.reduce((s, r) => s + Math.abs(r.mine / r.eye - 1), 0)) / e.length).toFixed(1)}%`,
);
const hits = e.reduce((s, r) => s + r.hits, 0);
const lines = e.reduce((s, r) => s + r.mine, 0);
const stitches = e.reduce((s, r) => s + r.eye, 0);
console.log(
  `line by line: ${hits} of ${lines} lines are on a stitch (${((100 * hits) / lines).toFixed(0)}%), ${hits} of ${stitches} stitches have a line (${((100 * hits) / stitches).toFixed(0)}%)`,
);
const m = out.filter((r) => r.middle);
const off = m.filter((r) => Math.abs(r.all / r.middle - 1) > 0.2);
console.log(
  `middle flower picked out whole in ${m.length - off.length} of ${m.length}, average miss ${((100 * m.reduce((s, r) => s + Math.abs(r.all / r.middle - 1), 0)) / m.length).toFixed(1)}%`,
);
console.log(
  `${no.length} pictures that must not get a price: ${no.length - priced.length} refused${priced.length ? ". WRONGLY PRICED: " + priced.map((r) => `${r.f} (${r.all})`).join(", ") : ""}`,
);
if (priced.length || off.length || e.reduce((v, r) => v + Math.abs(r.mine / r.eye - 1), 0) / e.length > 0.1)
  process.exit(1);
