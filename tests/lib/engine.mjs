// Runs the app's own counter outside the browser, on raw pictures, so many can be tested quickly. Same model
// file, same rules, same resizing.
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { createRequire } from "module";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const ort = require(path.join(root, "vendor/ort.wasm.min.js"));
ort.env.wasm.wasmPaths = pathToFileURL(path.join(root, "vendor") + "/").href;
ort.env.wasm.numThreads = 1;
// RULES='{"thr":0.4}' tries another setting without changing the app
export const rules = await import(pathToFileURL(path.join(root, "engine/count.js")).href);
Object.assign(rules.RULES, JSON.parse(process.env.RULES || "{}"));
const src = fs.readFileSync(path.join(root, "engine/counter.worker.js"), "utf8");
const cut = (name) => {
  const a = src.indexOf("function " + name);
  const b = src.indexOf("\n}\n", a);
  return src.slice(src.lastIndexOf("async", a) === a - 6 ? a - 6 : a, b + 3);
};
const { shrink, see } = new Function(
  "ort",
  "session",
  cut("shrink") +
    cut("see") +
    "return { shrink, see: (session, ...a) => { const f = " +
    "see" +
    "; return f(...a); } };",
).call(null, ort, null);
// Hands a result to the script that started this process. Wait for it: a process that ends at once can lose
// its last messages.
export const tell = (m) => new Promise((yes, no) => process.send(m, (e) => (e ? no(e) : yes())));
export async function open(model = path.join(root, "engine/model/counter.onnx")) {
  const session = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(model)), {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  const run = new Function("ort", "session", cut("shrink") + cut("see") + "return see;")(ort, session);
  return run;
}
export const side = await import(pathToFileURL(path.join(root, "engine/ridges.js")).href);
Object.assign(side.ROWS, JSON.parse(process.env.ROWS || "{}"));
// The small network for threads side by side, as the worker runs it. Pass it to count() as read.
export async function reader(file = process.env.ROWSNET || path.join(root, "engine/model/rows.onnx")) {
  const s = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(file)), {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  return async (data, rest, N) =>
    (
      await s.run({
        strip: new ort.Tensor("float32", data, [1, 3, 24, N]),
        rest: new ort.Tensor("float32", rest, [1, 2, N]),
      })
    ).answer.data;
}
const { around } = await import(pathToFileURL(path.join(root, "engine/counter.js")).href);
// What she sees first in the app: the flower nearest the middle, counted again from closer. app/measure.js
// does the same.
export async function flower(see, px, w, h) {
  const whole = await count(see, px, w, h);
  const g = rules.middleFlower(rules.flowers(whole.all, whole.thread), w, h);
  if (!g || ["none", "far"].includes(whole.flag)) return { ...whole, whole };
  const region = rules.regionOf(whole.all, g.idx, w, h);
  const b = around(rules.boxOf(region), { width: w, height: h });
  const x = Math.floor(b.x);
  const y = Math.floor(b.y);
  const W = Math.min(w - x, Math.ceil(b.w));
  const H = Math.min(h - y, Math.ceil(b.h));
  const part = new Uint8ClampedArray(W * H * 4);
  for (let j = 0; j < H; j++)
    part.set(px.subarray(((j + y) * w + x) * 4, ((j + y) * w + x + W) * 4), j * W * 4);
  return {
    ...(await count(see, part, W, H, {
      region,
      box: { x, y },
      from: whole.width ? (whole.scale * rules.RULES.want) / whole.width : 0,
    })),
    whole,
  };
}
// see: what open() gave. px: RGBA pixels.
export async function count(
  see,
  px,
  w,
  h,
  { region = null, from = 0, box = { x: 0, y: 0 }, read = null } = {},
) {
  const r = await rules.measure((s, part) => see(px, w, h, s, part), w, h, from);
  rules.tint(r, px, w, h);
  let j = rules.judge(r, box, region);
  if (read) j = await side.second(j, r.scale, px, w, h, region, box, read);
  return {
    ...j,
    all: r.marks,
    thread: {
      data: Uint8Array.from(r.o.subarray(5 * r.H * r.W, 6 * r.H * r.W), (v) => v * 255),
      W: r.W,
      H: r.H,
      s: r.scale / 2,
    },
    scale: r.scale,
    tried: r.tried,
    dropped: r.dropped || 0,
  };
}
// written by tests/lib/raw.py
export const raw = (f) => {
  const b = fs.readFileSync(f);
  const w = b.readUInt32LE(0);
  const h = b.readUInt32LE(4);
  return { w, h, px: new Uint8ClampedArray(b.buffer, b.byteOffset + 8, w * h * 4) };
};
