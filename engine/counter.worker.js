// Runs the network away from the page, so the screen never freezes while it counts.
// One request at a time: two overlapping runs on one onnxruntime-web session never finish, so every request
// waits in line.
const here = new URL("../", self.location.href).href;
const model = (f) =>
  fetch(here + "engine/model/" + f).then(async (r) => {
    if (!r.ok) throw new Error(f + " " + r.status);
    return new Uint8Array(await r.arrayBuffer());
  });
// on a first visit this takes seconds, so it is asked for before anything else
let early = model("counter.onnx");
early.catch(() => {});
importScripts("../vendor/ort.wasm.min.js");
const setup = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
let rules = null;
let session = null;
let side = null;
let reader = null;
let line = Promise.resolve();

// The smallest model there is: one number in, the same number out. Opening it starts the runtime while the
// real one is still on its way.
const TINY = Uint8Array.from(
  atob("CAg6NwoQCgFhEgFiIghJZGVudGl0eRIBZ1oPCgFhEgoKCAgBEgQKAggBYg8KAWISCgoICAESBAoCCAFCBAoAEBE="),
  (c) => c.charCodeAt(0),
);

async function ready() {
  if (session) return;
  const r = import(here + "engine/count.js");
  const cores = self.navigator?.hardwareConcurrency || 1;
  ort.env.wasm.wasmPaths = here + "vendor/";
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, cores - 1)) : 1;
  await (await ort.InferenceSession.create(TINY, setup)).release();
  const bytes = early || model("counter.onnx");
  early = null;
  rules = await r;
  session = await ort.InferenceSession.create(await bytes, setup);
}

// Threads that lie side by side are read by a second, smaller network. It is fetched the first time she draws
// around a part herself.
async function read(data, rest, N) {
  reader ||= await ort.InferenceSession.create(await model("rows.onnx"), setup);
  return (
    await reader.run({
      strip: new ort.Tensor("float32", data, [1, 3, 24, N]),
      rest: new ort.Tensor("float32", rest, [1, 2, N]),
    })
  ).answer.data;
}

// Photo pixels (RGBA) at scale s, as the network wants them: red, green and blue pictures one after another,
// 0 to 1, both sides a multiple of 16.
// box: only this piece of the photo.
function shrink(px, stride, s, box) {
  const { x: x0, y: y0, w, h } = box;
  const W = Math.max(16, Math.round(w * s));
  const H = Math.max(16, Math.round(h * s));
  const PW = (W + 15) & ~15;
  const PH = (H + 15) & ~15;
  const out = new Float32Array(3 * PW * PH);
  const plan = (n, N) => {
    const r = n / N;
    const from = [];
    const wt = [];
    for (let i = 0; i < N; i++) {
      const f = [];
      const v = [];
      // average of the pixels it covers
      if (r > 1) {
        const a = i * r;
        const b = Math.min(n, (i + 1) * r);
        for (let k = Math.floor(a); k < Math.ceil(b - 1e-9); k++) {
          f.push(k);
          v.push((Math.min(b, k + 1) - Math.max(a, k)) / (b - a));
        }
      } else {
        const c = Math.max(0, Math.min(n - 1, (i + 0.5) * r - 0.5));
        const k = Math.floor(c);
        const q = c - k;
        f.push(k, Math.min(n - 1, k + 1));
        v.push(1 - q, q);
      }
      from.push(f);
      wt.push(v);
    }
    return [from, wt];
  };
  const [fx, vx] = plan(w, W);
  const [fy, vy] = plan(h, H);
  const row = new Float32Array(3 * W);
  const rows = new Map();
  const across = (y) => {
    let r = rows.get(y);
    if (r) return r;
    r = new Float32Array(3 * W);
    for (let i = 0; i < W; i++) {
      const f = fx[i];
      const v = vx[i];
      let a = 0;
      let b = 0;
      let c = 0;
      for (let k = 0; k < f.length; k++) {
        const q = ((y + y0) * stride + x0 + f[k]) * 4;
        const u = v[k];
        a += px[q] * u;
        b += px[q + 1] * u;
        c += px[q + 2] * u;
      }
      r[i] = a;
      r[W + i] = b;
      r[2 * W + i] = c;
    }
    rows.set(y, r);
    if (rows.size > 64) rows.delete(rows.keys().next().value);
    return r;
  };
  for (let j = 0; j < H; j++) {
    row.fill(0);
    const f = fy[j];
    const v = vy[j];
    for (let k = 0; k < f.length; k++) {
      const r = across(f[k]);
      const u = v[k] / 255;
      for (let i = 0; i < 3 * W; i++) row[i] += r[i] * u;
    }
    for (let ch = 0; ch < 3; ch++) {
      const at = ch * PW * PH + j * PW;
      for (let i = 0; i < PW; i++) out[at + i] = row[ch * W + Math.min(i, W - 1)];
    }
  }
  for (let ch = 0; ch < 3; ch++)
    for (let j = H; j < PH; j++)
      out.copyWithin((ch * PH + j) * PW, (ch * PH + H - 1) * PW, (ch * PH + H) * PW);
  return { data: out, PW, PH, W, H };
}

async function see(px, w, h, s, box = { x: 0, y: 0, w, h }) {
  const i = shrink(px, w, s, box);
  const r = await session.run({ photo: new ort.Tensor("float32", i.data, [1, 3, i.PH, i.PW]) });
  const a = r.answer;
  const [, , AH, AW] = a.dims;
  const H = (i.H + 1) >> 1;
  const W = (i.W + 1) >> 1;
  if (H === AH && W === AW) return { o: a.data, H, W };
  const o = new Float32Array(7 * H * W);
  for (let c = 0; c < 7; c++)
    for (let y = 0; y < H; y++)
      o.set(a.data.subarray((c * AH + y) * AW, (c * AH + y) * AW + W), (c * H + y) * W);
  return { o, H, W };
}

async function count({ id, px, w, h, box, region, from, want, maps, middle, thr }) {
  await ready();
  px = new Uint8ClampedArray(px);
  const t0 = performance.now();
  let looks = 0;
  const r = await rules.measure(
    async (s, part) => {
      self.postMessage({ id, look: ++looks });
      return see(px, w, h, s, part);
    },
    w,
    h,
    from,
    thr,
    middle,
    want,
  );
  rules.tint(r, px, w, h);
  let thread = null;
  if (maps || middle) {
    const n = r.H * r.W;
    const data = new Uint8Array(n);
    for (let k = 0; k < n; k++) data[k] = r.o[5 * n + k] * 255;
    thread = { data, H: r.H, W: r.W, s: r.scale / 2 };
  }
  // the live camera wants its answer from this one look: the flower nearest the middle, or all there is
  if (middle) {
    const groups = rules.flowers(r.marks, thread);
    const one = middle === "one" && !rules.apart(groups) && rules.middleFlower(groups, w, h);
    const there = r.marks.map((m) => ({ ...m, x: m.x + box.x, y: m.y + box.y }));
    region = one ? rules.regionOf(there, one.idx, box.x + w, box.y + h) : null;
  }
  let j = rules.judge(r, box, region);
  // then the first counter has to do, and she is asked to look
  if (region?.drawn)
    try {
      side ||= await import(here + "engine/ridges.js");
      j = await side.second(j, r.scale, px, w, h, region, box, read);
    } catch (e) {
      console.warn("the thread reader did not start:", e?.message || e);
      if (j.flag === "ok") j = { ...j, flag: "check" };
    }
  const out = {
    ...j,
    all: r.marks.map((m) => ({ ...m, x: m.x + box.x, y: m.y + box.y })),
    scale: r.scale,
    want: r.want,
    tried: r.tried,
    dropped: r.dropped || 0,
    cloth: r.cloth || null,
    ms: Math.round(performance.now() - t0),
    threads: ort.env.wasm.numThreads,
  };
  out.marks = j.marks.map((m) => ({ ...m, x: m.x + box.x, y: m.y + box.y }));
  if (middle) out.box = region && rules.boxOf(region);
  if (maps) out.thread = thread;
  self.postMessage({ id, done: out }, maps ? [thread.data.buffer] : []);
}

self.onmessage = ({ data }) => {
  line = line
    .then(() =>
      data.warm
        ? ready().then(() => self.postMessage({ id: data.id, done: { threads: ort.env.wasm.numThreads } }))
        : count(data),
    )
    .catch((e) => self.postMessage({ id: data.id, fail: String(e?.message || e) }));
};
