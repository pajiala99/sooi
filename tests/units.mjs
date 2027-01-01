// Quick checks of the sums, the tag, the words and the rules.   node tests/units.mjs
import assert from "assert";
import fs from "fs";
import vm from "vm";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
let n = 0;
const test = (name, f) => {
  try {
    f();
    n++;
  } catch (e) {
    console.log("FAILED", name, "\n ", e.message);
    process.exitCode = 1;
  }
};
const P = await import("../shared/price.js");
const M = await import("../shared/map.js");
const W = await import("../shared/words.js");
const C = await import("../engine/count.js");

// the deck's own example must come out the same in the app
test("49 stitches at 5 a minute", () => {
  const p = P.price(49, 5);
  assert.equal(p.minutes, 9.8);
  assert.equal(p.base, 10.59);
  assert.equal(p.full, 12.71);
  assert.equal(p.ask, 13);
});
test("whole piece of 42 flowers", () => {
  const p = P.pieces(42, 49, 5);
  assert.equal(p.ask, 534);
  assert.equal(P.clock(p.minutes), "6 h 52 min");
});
test("the price of a whole piece can be checked by multiplying", () => {
  for (const [c, r] of [
    [53, 5],
    [8, 5],
    [131, 2.4],
    [49, 5],
  ]) {
    assert.equal(P.pieces(1, c, r).ask, P.price(c, r).ask);
    for (const k of [2, 42, 1250]) {
      const p = P.pieces(k, c, r);
      assert.equal(p.ask, Math.ceil(Math.round(p.one * k * 100) / 100 - 1e-9));
      assert.ok(p.ask <= P.price(c, r).ask * k);
    }
  }
  assert.equal(P.pieces(42, 0, 5), null);
});
test("what an offer pays", () => {
  assert.equal(P.paysADay(8, 9.8), 392);
  assert.equal(P.paysADay(13, 9.8), 637);
  assert.equal(P.fair(518), true);
  assert.equal(P.fair(517), false);
});
test("no price from nothing", () => {
  for (const [c, r] of [
    [0, 5],
    [49, 0],
    [-1, 5],
    [NaN, 5],
    [49, undefined],
  ])
    assert.equal(P.price(c, r), null);
});
test("an exact rupee is not rounded up again", () => {
  assert.equal(P.price(60, 1, { hour: 10 }).ask, 12);
});
test("the price is never below the wage at any speed", () => {
  for (let c = 1; c < 400; c += 7)
    for (let r = 0.5; r < 30; r += 0.7) {
      const p = P.price(c, r);
      assert.ok(P.paysADay(p.ask, p.minutes) >= 518, `${c} ${r}`);
    }
});
test("time in words", () => {
  assert.equal(P.clock(9.8), "9 min 48 s");
  assert.equal(P.clock(60), "1 h");
  assert.equal(P.clock(59.999), "1 h");
  assert.equal(P.clock(9.8, "hi"), "9 मिनट 48 सेकंड");
});

test("the address on a paper is the public one, and none while the app runs at home", () => {
  assert.equal(W.address("sooi.onrender.com"), "sooi.onrender.com");
  for (const home of [
    "",
    "localhost:8795",
    "127.0.0.1:80",
    "192.168.1.7:8795",
    "[::1]:8795",
    "macbook.local:8795",
  ])
    assert.equal(W.address(home), "", home);
});

// the tag
const marks = Array.from({ length: 49 }, (_, i) => ({
  x: 300 + 200 * Math.cos(i),
  y: 280 + 200 * Math.sin(i * 1.7),
  t: (i * 0.4) % Math.PI,
  L: 80,
}));
test("stitch map there and back", () => {
  const m = M.unpack(M.pack(marks));
  assert.equal(m.length, 49);
  const x0 = Math.min(...marks.map((q) => q.x));
  const y0 = Math.min(...marks.map((q) => q.y));
  const s = Math.max(Math.max(...marks.map((q) => q.x)) - x0, Math.max(...marks.map((q) => q.y)) - y0);
  m.forEach((q, i) => {
    assert.ok(
      Math.abs(q.x * s + x0 - marks[i].x) < 1 &&
        Math.abs(q.y * s + y0 - marks[i].y) < 1 &&
        C.turn(q.t, marks[i].t) < 0.03,
    );
  });
});
test("a broken or hostile tag is refused, never run", () => {
  for (const h of [
    "",
    "#",
    "#1.",
    "#1.%E0%A4%A",
    "#1.c=49",
    "#1.c=-3&r=5",
    "#1.c=9e9&r=5",
    "#2.c=49&r=5",
    "#1.c=abc&r=5",
    null,
    undefined,
  ])
    assert.equal(M.readTag(h), null, String(h));
  const g = M.readTag(
    "#1." + new URLSearchParams({ c: 49, r: 5, w: "<img src=x onerror=alert(1)>".repeat(9), m: "!!!" }),
  );
  assert.equal(g.w.length, 60);
  assert.equal(g.m, null);
});
test("the code on the tag can be scanned", () => {
  const box = {};
  vm.runInNewContext(read("vendor/qrcode.js") + "\n;this.q=qrcode;", box);
  const jsQR = createRequire(import.meta.url)("../vendor/jsQR.js");
  const text =
    "https://example.org/sooi/tag/#" +
    M.tagText({ c: 49, r: 5, n: 42, d: "2026-12-27", w: "सिमरन कौर", p: "पटियाला", m: M.pack(marks), s: 1 });
  const q = box.q(0, "L");
  q.addData(text);
  q.make();
  const k = q.getModuleCount();
  const z = 4;
  const S = (k + 8) * z;
  const px = new Uint8ClampedArray(S * S * 4).fill(255);
  for (let r = 0; r < k; r++)
    for (let c = 0; c < k; c++)
      if (q.isDark(r, c))
        for (let a = 0; a < z; a++)
          for (let b = 0; b < z; b++) {
            const o = (((r + 4) * z + a) * S + (c + 4) * z + b) * 4;
            px[o] = px[o + 1] = px[o + 2] = 0;
          }
  const got = jsQR(px, S, S)?.data;
  assert.equal(got, text);
  assert.equal(M.readTag(got.slice(got.indexOf("#"))).w, "सिमरन कौर");
  console.log(`   tag of 49 stitches: ${text.length} characters, ${k} squares a side`);
});

// words
test("every phrase in both languages, same blanks, no long dashes", () => {
  for (const [k, v] of Object.entries(W.W)) {
    assert.equal(v.length, 2, k);
    const g = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join();
    assert.equal(g(v[0]), g(v[1]), k);
    assert.ok(!/[—]/.test(v.join("")), k);
    assert.ok(/[\u0900-\u097F]/.test(v[1]) || !v[1], k + " has no Hindi");
  }
});
test("every phrase used exists, and every phrase is used", () => {
  const all = ["app", "shared", "tag"]
    .flatMap((d) =>
      fs
        .readdirSync(path.join(root, d))
        .filter((f) => f.endsWith(".js") && f !== "words.js")
        .map((f) => read(`${d}/${f}`)),
    )
    .join("\n");
  const used = new Set([...all.matchAll(/["'`]([a-zA-Z][a-zA-Z0-9]*)["'`]/g)].map((m) => m[1]));
  const called = [...all.matchAll(/\bt\(\s*"([a-zA-Z0-9]+)"/g)].map((m) => m[1]);
  for (const k of called) assert.ok(W.W[k], "missing phrase " + k);
  const idle = Object.keys(W.W).filter((k) => !used.has(k));
  if (idle.length) console.log("   phrases nobody uses:", idle.join(", "));
});
test("no emojis anywhere in the app", () => {
  for (const d of ["app", "shared", "tag", "engine"])
    for (const f of fs.readdirSync(path.join(root, d)))
      if (/\.(js|html|css)$/.test(f))
        assert.ok(!/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u.test(read(`${d}/${f}`)), f);
});

// rules
test("flowers are kept apart by colour and by distance", () => {
  const row = (x, c) =>
    Array.from({ length: 8 }, (_, i) => ({ x, y: 100 + i * 16, t: 0, L: 60, w: 14, p: 0.6, c }));
  const f = C.flowers([...row(100, [50, 60, 30]), ...row(300, [50, 60, 30]), ...row(165, [50, -40, 10])]);
  assert.deepEqual(
    f.map((g) => g.n),
    [8, 8, 8],
  );
});
// made-up flowers: arms are two slanting rows meeting at a middle line; petals are filled ovals round a
// centre
const star = (cx, cy, arms = 4, n = 7, w = 14, turn = 0) =>
  Array.from({ length: arms }, (_, k) => turn + (k * 2 * Math.PI) / arms).flatMap((a) =>
    [1, -1].flatMap((side) =>
      Array.from({ length: n }, (_, i) => {
        const s = w * (0.75 + i * 1.1);
        const L = w * 3.4 * (i > n - 3 ? 0.7 : 1);
        const t = a + side * 0.75;
        return {
          x: cx + Math.cos(a) * s + (Math.cos(t) * L) / 2,
          y: cy + Math.sin(a) * s + (Math.sin(t) * L) / 2,
          t,
          L,
          w,
          c: [50, 60, 30],
        };
      }),
    ),
  );
const petals = (cx, cy, many = 8, w = 12) =>
  Array.from({ length: many }, (_, k) => (k * 2 * Math.PI) / many).flatMap((a) =>
    Array.from({ length: 7 }, (_, i) => {
      const s = w * (2.2 + i);
      const L = w * (1.6 + 3 * Math.sin((Math.PI * (i + 0.7)) / 7.4)) * 0.9;
      const t = a + Math.PI / 2;
      return { x: cx + Math.cos(a) * s, y: cy + Math.sin(a) * s, t, L, w, c: [40, 10, -50] };
    }),
  );
const sizes = (ms) => C.flowers(ms).map((g) => g.n);
test("one flower stays one flower", () => {
  for (const arms of [4, 5, 6, 8])
    for (const turn of [0, 0.4]) assert.deepEqual(sizes(star(300, 300, arms, 7, 14, turn)), [arms * 14]);
});
test("two flowers whose tips touch are two flowers", () => {
  const one = star(300, 300);
  const r = Math.max(...one.map((m) => m.x + (Math.cos(m.t) * m.L) / 2)) - 300;
  for (const gap of [-6, 0, 6])
    assert.deepEqual(sizes([...one, ...star(300 + 2 * r + gap, 300)]), [56, 56], "gap " + gap);
});
test("a row of five flowers that touch", () => {
  const one = star(300, 300);
  const r = Math.max(...one.map((m) => m.x + (Math.cos(m.t) * m.L) / 2)) - 300;
  assert.deepEqual(
    sizes(Array.from({ length: 5 }, (_, i) => star(300 + 2 * r * i, 300)).flat()),
    [56, 56, 56, 56, 56],
  );
});
test("petals round one centre stay together", () => {
  for (const many of [5, 6, 8]) assert.deepEqual(sizes(petals(300, 300, many)), [many * 7], many + " petals");
});
test("a cloth sewn from edge to edge is not cut up", () => {
  const all = Array.from({ length: 30 }, (_, j) =>
    Array.from({ length: 8 }, (_, i) => ({
      x: 60 + i * 62,
      y: 40 + j * 15,
      t: 0.02,
      L: 58,
      w: 14,
      c: [50, 60, 30],
    })),
  ).flat();
  assert.equal(sizes(all)[0], 240);
});
const wheel = (cx, cy, n = 48, gone = []) =>
  Array.from({ length: n }, (_, i) => ({
    x: cx + 80 * Math.cos((6.2832 * i) / n),
    y: cy + 80 * Math.sin((6.2832 * i) / n),
    t: (6.2832 * i) / n,
    L: 130,
    w: 10,
  })).filter((_, i) => !gone.includes(i));
test("a wheel stays one flower even when rays are missed", () => {
  assert.deepEqual(sizes(wheel(300, 300)), [48]);
  const gone = [9, 10, 11, 12, 13, 14, 15, 33, 34, 35, 36, 37, 38, 39];
  assert.deepEqual(sizes(wheel(300, 300, 48, gone)), [34], "two halves");
  assert.deepEqual(
    sizes([...wheel(300, 300, 48, gone), ...wheel(600, 300, 48, gone)]),
    [34, 34],
    "two wheels side by side, each in halves",
  );
  assert.equal(
    C.hubOf(Array.from({ length: 12 }, (_, i) => ({ x: 100, y: 100 + 12 * i, t: 0.02 * i, L: 80, w: 10 }))),
    null,
    "a leaf has no centre",
  );
  assert.equal(C.hubOf(star(300, 300)), null, "nor has a star of slanting stitches");
});
test("a chosen flower keeps its own stitches", () => {
  const ms = [
    ...Array.from({ length: 8 }, (_, i) => ({ x: 100, y: 100 + i * 16, t: 0, L: 60, w: 14 })),
    ...Array.from({ length: 8 }, (_, i) => ({ x: 175, y: 100 + i * 16, t: 0, L: 60, w: 14 })),
  ];
  const g = C.regionOf(ms, [0, 1, 2, 3, 4, 5, 6, 7], 400, 400);
  assert.equal(ms.filter((m) => C.within(g, m.x, m.y)).length, 8);
  const b = C.boxOf(g);
  assert.ok(b.x < 75 && b.x + b.w > 125 && b.x + b.w < 175);
});
test("a drawn line is filled just as asking point by point would fill it, also when it crosses itself", () => {
  let r = 7;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let q = 0; q < 12; q++) {
    const w = 300 + Math.floor(rnd() * 900);
    const h = 300 + Math.floor(rnd() * 900);
    const p = Array.from({ length: 3 + Math.floor(rnd() * 60) }, () => [
      rnd() * w * 1.1 - 9,
      rnd() * h * 1.1 - 9,
    ]);
    const g = C.regionFrom(p, w, h);
    let bad = 0;
    for (let y = 0; y < g.H; y++)
      for (let x = 0; x < g.W; x++)
        if ((C.inside(p, (x + 0.5) * g.cell, (y + 0.5) * g.cell) ? 1 : 0) !== g.data[y * g.W + x]) bad++;
    assert.equal(bad, 0);
  }
});
test("two parts of one flower become one", () => {
  const a = C.regionFrom(
    [
      [10, 10],
      [60, 10],
      [60, 60],
      [10, 60],
    ],
    300,
    300,
  );
  const b = C.regionFrom(
    [
      [100, 100],
      [160, 100],
      [160, 160],
      [100, 160],
    ],
    300,
    300,
  );
  const g = C.join(a, b);
  assert.ok(C.within(g, 30, 30) && C.within(g, 130, 130) && !C.within(g, 80, 80));
  assert.ok(!C.within(a, 130, 130), "the first part itself is not changed, or undo would be wrong");
});
test("drawing around a flower", () => {
  const g = C.regionFrom(
    [
      [50, 50],
      [150, 50],
      [150, 150],
      [50, 150],
    ],
    300,
    300,
  );
  assert.ok(C.within(g, 100, 100) && !C.within(g, 200, 100));
});
// an answer of the network made by hand: each stitch is one bright place in the middle of its own thread
const answer = (list, H = 80, W = 80) => {
  const n = H * W;
  const o = new Float32Array(7 * n);
  o.fill(1, 5 * n, 6 * n);
  for (const { x, y, t, L, w, p = 0.9 } of list) {
    const k = Math.floor(y / 2) * W + Math.floor(x / 2);
    o[k] = p;
    o[n + k] = Math.cos(2 * t);
    o[2 * n + k] = Math.sin(2 * t);
    o[3 * n + k] = Math.log(L / 32);
    o[4 * n + k] = Math.log(w / 10);
  }
  return C.marks(o, H, W);
};
test("a stitch marked twice counts once, two rays of a wheel count twice", () => {
  const ray = (a, f = 0.5) => ({
    x: 80 + 60 * f * Math.cos(a),
    y: 80 + 60 * f * Math.sin(a),
    t: a,
    L: 60,
    w: 10,
  });
  assert.equal(answer([ray(0, 0.45), ray(0.02, 0.62)]).length, 1, "one stitch, two marks");
  assert.equal(
    answer([0, 0.16, 0.32, 0.48].map((a) => ray(a))).length,
    4,
    "four rays whose middles lie half a thread apart",
  );
  assert.equal(
    answer([
      { x: 60, y: 60, t: 0, L: 60, w: 10 },
      { x: 60, y: 70, t: 0, L: 60, w: 10 },
    ]).length,
    2,
    "two stitches side by side",
  );
});
test("the back of a cloth is not cut into flowers", () => {
  const g = (...n) => n.map((k) => ({ n: k }));
  assert.equal(C.apart(g(3, 2, 2, 1, 1, 1)), true);
  assert.equal(C.apart(g(50, 48, 3)), false);
  assert.equal(C.apart(g(9)), false);
  assert.equal(C.apart(g(2, 1)), false);
  assert.equal(C.apart([]), false);
  // seen on a photo of the back: one chance group of 12, and nearly all the others alone or in pairs
  assert.equal(C.apart(g(12, 7, 7, 7, ...Array(40).fill(2), ...Array(45).fill(1))), true);
  assert.equal(C.apart(g(39, 4, 4, 4, 3, 2, 1)), false, "one flower, and the edges of others");
});
test("turn between two lines", () => {
  assert.ok(Math.abs(C.turn(0.1, Math.PI - 0.1) - 0.2) < 1e-9);
  assert.ok(Math.abs(C.turn(3, 3 + Math.PI)) < 1e-9);
});
test("a blurred picture is told from a sharp one, whatever the size of its marks", () => {
  const w = 300;
  const h = 240;
  const stripes = (wide, blur) => {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let v = 0;
        let n = 0;
        for (let k = -Math.ceil(3 * blur); k <= 3 * blur; k++) {
          const g = blur ? Math.exp(-(k * k) / (2 * blur * blur)) : 1;
          v += g * (Math.floor((x + k + 9000) / wide) % 2);
          n += g;
        }
        px.set([(v / n) * 200 + 20, (v / n) * 200 + 20, (v / n) * 200 + 20, 255], (y * w + x) * 4);
      }
    return C.softness(px, w, h);
  };
  for (const wide of [14, 24, 40]) assert.ok(stripes(wide, 0) < 2, `sharp ${wide}: ${stripes(wide, 0)}`);
  // big blurred marks are what sharpness() misses
  for (const wide of [40, 70])
    assert.ok(stripes(wide, 6) > C.RULES.soft, `blurred ${wide}: ${stripes(wide, 6)}`);
  for (const wide of [24, 40, 70])
    assert.ok(stripes(wide, 4) > C.RULES.softAsk, `soft ${wide}: ${stripes(wide, 4)}`);
  assert.equal(C.softness(new Uint8ClampedArray(w * h * 4).fill(90), w, h), 0);
});
test("thread without marks is noticed", () => {
  const w = 300;
  const h = 200;
  const cloth = [205, 195, 175];
  const go = (thread, rows, region = null) => {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        px.set([...(x >= 100 && x < 200 && y >= 40 && y < 160 ? thread : cloth), 255], (y * w + x) * 4);
    const marks = Array.from({ length: rows }, (_, k) => ({
      x: 150,
      y: 45 + 10 * k,
      t: 0,
      L: 100,
      w: 10,
      c: C.lab(...thread),
    }));
    return C.unmarked({ pic: { px, w, h }, marks, cloth: C.lab(...cloth) }, marks, { x: 0, y: 0 }, region);
  };
  const half = go([180, 30, 60], 6);
  assert.ok(half > 0.3 && half < 0.6, `half of it: ${half}`);
  assert.ok(go([180, 30, 60], 12) < 0.05, "all of it");
  assert.equal(go([200, 188, 168], 6), 0, "the cloth's own colour says nothing");
  assert.ok(
    go(
      [180, 30, 60],
      6,
      C.regionFrom(
        [
          [95, 35],
          [205, 35],
          [205, 100],
          [95, 100],
        ],
        w,
        h,
      ),
    ) < 0.05,
    "outside the line she drew nothing counts",
  );
});
// threads side by side: engine/ridges.js. A plain drawn bar and a stand-in for the small network, so this
// tests the walking and the rule, not the model
const K = await import("../engine/ridges.js");
const { around } = await import("../engine/counter.js");
const later = async (name, f) => {
  try {
    await f();
    n++;
  } catch (e) {
    console.log("FAILED", name, "\n ", e.message);
    process.exitCode = 1;
  }
};
const bar = (threads, wide, long, turn) => {
  const w = 420;
  const h = 420;
  const px = new Uint8ClampedArray(w * h * 4);
  const c = Math.cos(turn);
  const q = Math.sin(turn);
  const L = (threads * wide) / 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x - 210) * c + (y - 210) * q;
      const v = -(x - 210) * q + (y - 210) * c;
      const on = Math.abs(u) < L && Math.abs(v) < long / 2;
      const z = on ? 0.35 + 0.65 * Math.sin((((u + L) % wide) / wide) * Math.PI) : 1;
      const k = (y * w + x) * 4;
      px[k] = on ? 200 * z : 225;
      px[k + 1] = on ? 40 * z : 215;
      px[k + 2] = on ? 60 * z : 190;
      px[k + 3] = 255;
    }
  const m = 9;
  return {
    w,
    h,
    px,
    ring: [
      [-L - m, -long / 2 - m],
      [L + m, -long / 2 - m],
      [L + m, long / 2 + m],
      [-L - m, long / 2 + m],
    ].map(([u, v]) => [210 + u * c - v * q, 210 + u * q + v * c]),
  };
};
const plainEye = async (data, rest, N) => {
  const o = new Float32Array(3 * N);
  const a = new Float32Array(N);
  const at = [];
  for (let i = 0; i < N; i++) for (let r = 0; r < 24; r++) a[i] += data[r * N + i] / 24;
  for (let i = 2; i < N - 2; i++)
    if (rest[i] && a[i] >= a[i - 1] && a[i] > a[i + 1] && a[i] > a[i - 2] && a[i] > a[i + 2] + 1) at.push(i);
  for (const i of at) {
    o[i] = 0.9;
    o[2 * N + i] = 1;
  }
  o.fill(at.length > 1 ? (at.at(-1) - at[0]) / (at.length - 1) : 7, N, 2 * N);
  return o;
};
for (const [threads, wide, long, turn] of [
  [24, 9, 130, 0],
  [30, 8, 160, 0.4],
  [18, 12, 170, 1.2],
])
  await later(`it walks over ${threads} threads lying side by side`, async () => {
    const p = bar(threads, wide, long, turn);
    const g = C.regionFrom(p.ring, p.w, p.h);
    const r = await K.ridges(p.px, p.w, p.h, g, wide * 1.1, plainEye);
    assert.ok(Math.abs(r.count - threads) <= 1, `${r.count} of ${threads}`);
    assert.ok(
      r.marks.every((m) => C.within(g, m.x, m.y)),
      "every mark lies inside the line she drew",
    );
    assert.ok(Math.abs(r.gap / wide - 1) < 0.15, "it knows how wide the threads are: " + r.gap);
    const b = around(C.boxOf(g), { width: p.w, height: p.h });
    const x = Math.floor(b.x);
    const y = Math.floor(b.y);
    const W = Math.min(p.w - x, Math.ceil(b.w));
    const H = Math.min(p.h - y, Math.ceil(b.h));
    assert.ok(W < p.w && H < p.h);
    const part = new Uint8ClampedArray(W * H * 4);
    for (let j = 0; j < H; j++)
      part.set(p.px.subarray(((j + y) * p.w + x) * 4, ((j + y) * p.w + x + W) * 4), j * W * 4);
    const s = await K.ridges(part, W, H, g, wide * 1.1, plainEye, { x, y });
    assert.equal(s.count, r.count);
    assert.ok(
      s.marks.every((m, i) => Math.hypot(m.x + x - r.marks[i].x, m.y + y - r.marks[i].y) < 0.01),
      "a piece of the photo gives the same marks in the same places",
    );
  });
await later(
  "blocks apart from each other, inside one line, are all counted, and thread left out makes it less sure",
  async () => {
    const w = 420;
    const h = 420;
    const draw = (...blocks) => {
      const px = new Uint8ClampedArray(w * h * 4);
      for (let k = 0; k < w * h; k++) px.set([225, 215, 190, 255], k * 4);
      for (const [cx, cy, threads, wide, long, turn] of blocks)
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const u = (x - cx) * Math.cos(turn) + (y - cy) * Math.sin(turn);
            const v = -(x - cx) * Math.sin(turn) + (y - cy) * Math.cos(turn);
            const L = (threads * wide) / 2;
            if (Math.abs(u) >= L || Math.abs(v) >= long / 2) continue;
            const z = 0.35 + 0.65 * Math.sin((((u + L) % wide) / wide) * Math.PI);
            px.set([200 * z, 40 * z, 60 * z, 255], (y * w + x) * 4);
          }
      return px;
    };
    const g = C.regionFrom(
      [
        [70, 70],
        [350, 70],
        [350, 350],
        [70, 350],
      ],
      w,
      h,
    );
    const one = [143, 143, 14, 9, 126, 0];
    const two = [277, 143, 14, 9, 126, Math.PI / 2];
    const three = [143, 269, 14, 9, 126, Math.PI / 2];
    const bit = [300, 300, 4, 9, 30, 0];
    const all = await K.ridges(draw(one, two, three), w, h, g, 10, plainEye);
    const more = await K.ridges(draw(one, two, three, bit), w, h, g, 10, plainEye);
    assert.ok(Math.abs(all.count - 42) <= 2, all.count + " of 42");
    assert.ok(Math.abs(more.count - 42) <= 2, "a small bit of a neighbour is not counted: " + more.count);
    assert.ok(more.left > all.left, "but it is remembered");
  },
);
test("two or three lines on one stitch become one mark, where threads lie side by side", () => {
  const read = (row, n, x) =>
    Array.from({ length: n }, (_, i) => ({
      x: x + i * 4,
      y: 10,
      t: i % 2 ? 0.02 : Math.PI - 0.02,
      L: 40,
      w: 4,
      p: 0.9,
      row,
    }));
  const other = { x: 5, y: 90, t: 1, L: 9, w: 3, p: 0.8 };
  const all = [...read(0, 12, 0), other, ...read(1, 9, 100), ...read(1000, 6, 200)];
  assert.deepEqual(C.bundle(all, 1), all);
  const two = C.bundle(all, 2);
  const three = C.bundle(all, 3);
  assert.equal(two.length, 6 + 1 + 5 + 3);
  assert.equal(three.length, 4 + 1 + 3 + 2);
  assert.ok(two.includes(other), "an ordinary stitch stays as it is");
  const m = two[0];
  assert.ok(m.x === 2 && m.y === 10 && m.w === 8 && m.L === 40, JSON.stringify(m));
  assert.ok(
    Math.min(m.t, Math.PI - m.t) < 1e-6,
    "two nearly level lines give a level one, not an upright one: " + m.t,
  );
  assert.ok(
    two.slice(0, 6).every((q, i) => q.x === 2 + 8 * i),
    "each stands in the middle of its two lines",
  );
  assert.deepEqual(C.bundle([], 2), []);
  // the first counter gives its marks in no order
  const bare = (n, x, y) =>
    Array.from({ length: n }, (_, i) => ({ x: x + i * 5, y: y + (i % 3), t: 1.5, L: 40, w: 4, p: 0.9 }));
  const mixed = [...bare(12, 0, 0), ...bare(8, 0, 300)].sort(
    (a, b) => Math.sin(a.x * 7 + a.y) - Math.sin(b.x * 7 + b.y),
  );
  const found = C.lined(mixed);
  const pairs = C.bundle(found, 2);
  const short = mixed.map((m) => ({ ...m, L: 14 }));
  assert.equal(pairs.length, 6 + 4);
  assert.ok(
    pairs.every((q) => q.w === 8 && (q.x - 2.5) % 10 === 0),
    "it joins neighbours: " + pairs.map((q) => q.x),
  );
  assert.equal(pairs.filter((q) => q.y > 200).length, 4, "and never one from each petal");
  assert.equal(C.bundle(found, 3).length, 4 + 3);
  assert.equal(C.lined(short), short, "short stitches get no rows");
  assert.equal(C.bundle(short, 2).length, 20, "so they are never joined");
  assert.equal(C.lined(all), all, "the rows of the thread reader stay");
  assert.deepEqual(C.lined([]), []);
});
{
  const { readable } = await import("../engine/align.js");
  const film = (good, share, all = 20) =>
    Array.from({ length: all }, (_, i) => ({
      r: { flag: i < good ? "ok" : "tight" },
      T: i ? { share } : {},
    }));
  test("a film Sooi can read: some of its pictures would pass as photos, and they lie on each other", () => {
    assert.ok(readable(film(5, 0.97)));
    assert.ok(!readable(film(0, 0.97)), "it would refuse every picture as a photo");
    assert.ok(!readable(film(1, 0.97)));
    assert.ok(!readable(film(9, 0.56)), "two scenes cut together");
  });
}
test("which counter is believed", () => {
  const thin = (k) => [8, 9, 10, 11, 12, 13].map((w) => ({ L: w * k, w }));
  const sure = { marks: [{}, {}, {}], count: 3, second: 3.2, sure: 0.8, score: K.ROWS.trust + 0.1, long: 20 };
  const not = { ...sure, score: K.ROWS.trust - 0.1 };
  const j = { flag: "ok", count: 2, marks: thin(9), sure: 0.7 };
  const short = { ...j, marks: thin(4) };
  const middle = { ...j, marks: thin(7) };
  assert.equal(K.settle(j, null), j);
  assert.equal(K.settle(short, sure), short, "stitches that stand apart stay with the main network");
  assert.equal(K.settle(middle, not), middle, "so do longer ones the thread reader is not sure of");
  assert.equal(K.settle(middle, { ...sure, long: 5 }), middle, "both must find the threads long");
  for (const q of [j, middle, { ...j, flag: "tight" }]) {
    const r = K.settle(q, sure);
    assert.ok(
      r.rows && r.count === 3 && r.flag === "check" && r.marks === sure.marks,
      "a sure thread reader speaks, and she is asked to check",
    );
  }
  assert.equal(K.settle(j, not).flag, "tight", "long thin lines it can't read get no price");
  assert.equal(K.settle(j, { ...not, count: 2 }).flag, "tight", "not even if both counters agree");
  const none = { ...j, flag: "none", count: 0, marks: [] };
  for (const q of [not, sure])
    assert.equal(
      K.settle(none, q),
      none,
      "where the first counter sees nothing there is no price, however sure the other is: a reel of thread has threads side by side too",
    );
  const few = { ...j, flag: "tight", count: 3, marks: thin(9).slice(0, 3) };
  assert.equal(K.settle(few, sure), few);
  const b = K.settle(j, { big: true });
  assert.ok(b.flag === "tight" && b.big, "a part far larger than one petal, with long threads: no price");
  assert.equal(
    K.settle(short, { big: true }),
    short,
    "with short stitches the first counter goes on as before",
  );
  assert.ok(
    K.ROWS.slim < C.RULES.askSlim && C.RULES.askSlim < C.RULES.slim,
    "between the two there is room for both counters",
  );
});
test("the longer and thinner the lines, the less the first counter is believed", () => {
  const W = 40;
  const H = 40;
  const n = W * H;
  const go = (k) => {
    const o = new Float32Array(7 * n);
    o.fill(0.012, 6 * n);
    const m = Array.from({ length: 10 }, (_, i) => ({ x: 40, y: 6 + i * 7, t: 0, L: 7 * k, w: 7, p: 0.9 }));
    for (let y = 2; y < 38; y++)
      for (let x = 0; x < W; x++) if (Math.abs(x - 20) < (7 * k) / 4) o[5 * n + y * W + x] = 1;
    o.fill(10 / n, 6 * n);
    return C.judge({ o, H, W, scale: 1, marks: m, sharp: 1, soft: 1 }, { x: 0, y: 0 }, null);
  };
  const at = [5, 9, 10.5].map((k) => go(k));
  assert.deepEqual(
    at.map((r) => r.slim),
    [5, 9, 10.5],
  );
  assert.deepEqual(
    at.map((r) => r.flag),
    ["ok", "check", "tight"],
    JSON.stringify(at.map((r) => ({ ...r, marks: 0 }))),
  );
});
test("marks on a pattern printed on the cloth are left out, stitches in a shade of the cloth stay", () => {
  const W = 100;
  const H = 100;
  const n = W * H;
  const cloth = [171, 62, 76];
  const blue = [58, 66, 150];
  const dark = [112, 34, 46];
  const go = (print, sure) => {
    const px = new Uint8ClampedArray(4 * 200 * 200);
    const o = new Float32Array(7 * n);
    const bar = (m, c) => {
      const cells = new Set();
      for (let y = 0; y < 200; y++)
        for (let x = 0; x < 200; x++)
          if (Math.abs(x - m.x) <= m.L / 2 && Math.abs(y - m.y) <= m.w / 2) {
            px.set(c, (y * 200 + x) * 4);
            cells.add((y >> 1) * W + (x >> 1));
          }
      for (const k of cells) {
        o[5 * n + k] = 1;
        o[6 * n + k] = 1 / cells.size;
      }
    };
    for (let k = 0; k < 200 * 200; k++) px.set([...cloth, 255], k * 4);
    const at = (i) => ({ x: 20 + (i % 5) * 38, y: 12 + Math.floor(i / 5) * 30, t: 0, L: 22, w: 8 });
    const marks = Array.from({ length: 20 }, (_, i) => ({ ...at(i), p: 0.8 }));
    const ink = Array.from({ length: print }, (_, i) => ({ ...at(20 + i), p: i < sure ? 0.75 : 0.48 }));
    marks.forEach((m) => bar(m, blue));
    ink.forEach((m) => bar(m, dark));
    const r = C.tint({ marks: [...marks, ...ink], o, H, W, scale: 1 }, px, 200, 200);
    return {
      r,
      thread: (m) => o[5 * n + (Math.round(m.y) >> 1) * W + (Math.round(m.x) >> 1)],
      ink,
      marks,
      j: C.judge(r, { x: 0, y: 0 }, null),
    };
  };
  const a = go(8, 0);
  assert.equal(a.r.marks.length, 20, "the print goes");
  assert.equal(a.r.stain, 8);
  assert.ok(
    a.ink.every((m) => a.thread(m) === 0) && a.marks.every((m) => a.thread(m) === 1),
    "and it is not taken for thread without a mark",
  );
  assert.equal(a.j.second, 20, "the second count leaves it out too");
  assert.equal(a.j.flag, "check", "she is asked to look");
  const b = go(8, 4);
  assert.equal(b.r.marks.length, 28, "when the network is sure of half of them they are stitches");
  assert.ok(!b.r.stain);
  assert.equal(go(3, 0).r.marks.length, 23, "one or two odd marks prove nothing");
  assert.equal(go(15, 0).r.marks.length, 35, "nor may it take away most of a count");
  assert.ok(
    C.shadeOf([33, 38, -3], [49, 55, 8]) < 22 && C.shadeOf([15, 1, 0], [49, 55, 8]) > 22,
    "a stain is a shade of the cloth, black thread is not",
  );
});
await later("a part far larger than one petal is not looked at", async () => {
  const w = 1500;
  const px = new Uint8ClampedArray(w * w * 4).fill(200);
  const g = C.regionFrom(
    [
      [5, 5],
      [w - 5, 5],
      [w - 5, w - 5],
      [5, w - 5],
    ],
    w,
    w,
  );
  const no = () => {
    throw new Error("it was asked");
  };
  assert.deepEqual(await K.ridges(px, w, w, g, 7, no), { big: true });
});
await later("a flower she only tapped, or a blurred photo, is never given to the thread reader", async () => {
  const no = () => {
    throw new Error("it was asked");
  };
  const j = { flag: "ok", marks: [], width: 10 };
  assert.equal(await K.second(j, 1, null, 9, 9, null, { x: 0, y: 0 }, no), j);
  assert.equal(await K.second(j, 1, null, 9, 9, { data: [] }, { x: 0, y: 0 }, no), j);
  for (const flag of ["blur", "far"]) {
    const b = { ...j, flag };
    assert.equal(await K.second(b, 1, null, 9, 9, { drawn: true, data: [] }, { x: 0, y: 0 }, no), b);
  }
});
const samples = await import("../samples/index.js");
test("every label the run guide names is really on the screen", () => {
  const names = [...read("shared/words.js").matchAll(/([A-Za-z0-9]+): \[/g)]
    .map((m) => W.words?.[m[1]]?.[0] ?? W.t(m[1]))
    .concat([...samples.SAMPLES, samples.BACK].map((q) => q.name.en));
  for (const [, b] of read("HOW_TO_RUN.md").matchAll(/\*\*([^*]+)\*\*/g))
    assert.ok(names.includes(b.replace(/\.$/, "")), "not on the screen: " + b);
});
test("the front page, the README and the tech note give the same figures, and the front page's sum is the app's", () => {
  const plain = (f) =>
    read(f)
      .replace(/<\/?(b|small|span|a|div)\b[^>]*>/g, "")
      .replace(/\s+/g, " ");
  const site = plain("site/index.html");
  const F = JSON.parse(read("site/flower.json"));
  const p = P.price(F.count, F.perMin);
  assert.equal(F.marks.length, F.count);
  assert.equal(F.ask, p.ask);
  for (const v of [
    `${F.count} stitches ÷ ${F.perMin} a minute`,
    P.clock(p.minutes),
    P.rs(p.base, 2),
    P.rs(p.full, 2),
    P.rs(p.ask),
  ])
    assert.ok(site.includes(v), "front page: " + v);
  for (const f of ["site/index.html", "README.md", "note/make.py"])
    for (const v of [
      "241",
      "252",
      "7.0%",
      "5.5%",
      "36 of 37 and 36 of 38",
      "336",
      "286",
      "5.0%",
      "12.7%",
      "2.7%",
      "5 to 9 seconds",
      "843,027",
      "302,555",
      "1.7 MB",
      "0.6 MB",
    ])
      assert.ok(plain(f).includes(v), `${f}: ${v}`);
});

// ---- the live camera ----
const A = await import("../engine/aim.js");
const G = await import("../engine/align.js");
// A made-up cloth whose brightness is known everywhere, so that it can be moved, turned and sized exactly.
const patch = (seed) => {
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const blobs = Array.from({ length: 70 }, () => [
    r() * 1.6 - 0.8,
    r() * 1.6 - 0.8,
    0.02 + r() * 0.05,
    r() - 0.5,
  ]);
  return (x, y) => {
    let v = 110;
    for (const [a, b, s, k] of blobs) {
      const d = ((x - a) ** 2 + (y - b) ** 2) / (s * s);
      if (d < 12) v += 130 * k * Math.exp(-d);
    }
    return v;
  };
};
// what the camera sees when the cloth has moved as T says
const camera = (cloth, T, bright = 1) => {
  const g = new Float32Array(A.N * A.N);
  const at = (i) => (i + 0.5) / A.N - 0.5;
  for (let j = 0; j < A.N; j++)
    for (let i = 0; i < A.N; i++) g[j * A.N + i] = bright * cloth(...G.back(T, at(i), at(j)));
  return g;
};
const hand = (k) => {
  const s = 1 + 0.12 * k;
  const a = 0.14 * k;
  return { a: s * Math.cos(a), b: s * Math.sin(a), x: 0.11 * k, y: -0.08 * k };
};
test("the lines stay on the cloth while the hand moves", () => {
  const cloth = patch(11);
  const where = A.follow(camera(cloth, G.SAME));
  let worst = 0;
  for (let i = 1; i <= 24; i++) {
    const T = hand(i / 24);
    const got = where(camera(cloth, T, 1 + 0.2 * Math.sin(i)));
    assert.ok(got, "lost at step " + i);
    for (const [x, y] of [
      [0.3, 0.3],
      [-0.3, 0.3],
      [0, 0],
    ]) {
      const [a, b] = G.move(T, x, y);
      const [c, d] = G.move(got, x, y);
      worst = Math.max(worst, Math.hypot(a - c, b - d));
    }
  }
  assert.ok(worst < 0.003, `off by ${(worst * 100).toFixed(2)}% of the picture`);
});
test("and it says so when the cloth is gone", () => {
  const where = A.follow(camera(patch(11), G.SAME));
  assert.equal(where(camera(patch(99), G.SAME)), null);
  assert.equal(A.follow(new Float32Array(A.N * A.N).fill(90))(new Float32Array(A.N * A.N).fill(90)), null);
  assert.ok(A.busy(camera(patch(11), G.SAME)) > A.AIM.plain);
  assert.equal(A.light(new Float32Array(9).fill(40)), 40);
});
test("two moves one after the other", () => {
  const [p, q] = [hand(0.7), hand(-0.4)];
  const both = A.chain(p, q);
  const one = G.move(q, ...G.move(p, 0.2, -0.3));
  G.move(both, 0.2, -0.3).forEach((v, i) => assert.ok(Math.abs(v - one[i]) < 1e-9));
  assert.ok(A.drift(p, p) === 0 && A.drift(p, q) > 0.1);
});
test("what the live camera tells her", () => {
  const side = 1000;
  const got = { flag: "ok", count: 53, scale: 0.5, width: 10, box: { x: 200, y: 200, w: 600, h: 600 } };
  const say = (more, got2 = {}) => A.advice({ side, got: { ...got, ...got2 }, ...more });
  assert.equal(say({}), "good");
  assert.equal(say({}, { flag: "check" }), "good");
  assert.equal(say({ dark: true, moving: true }), "dark");
  assert.equal(say({ moving: true }), "still");
  assert.equal(A.advice({ got: null }), "look");
  assert.equal(say({}, { flag: "none", box: null }), "point");
  assert.equal(say({}, { flag: "none", hazy: true }), "sharp");
  assert.equal(say({}, { flag: "blur" }), "sharp");
  assert.equal(say({}, { flag: "far" }), "closer");
  assert.equal(say({}, { width: 2.5 }), "closer", "thread 5 pixels wide");
  assert.equal(say({}, { box: { x: 0, y: 200, w: 600, h: 600 } }), "cut");
  assert.equal(say({}, { box: { x: 500, y: 200, w: 500, h: 600 } }), "cut");
  assert.equal(say({}, { flag: "tight" }), "tight");
  assert.equal(say({}, { box: null }), "good", "the back of the cloth: there is no flower to cut off");
  // every one of them has words
  for (const k of "Dark Still Look Point Closer Sharp Cut Tight Good".split(" "))
    assert.ok(W.W["aim" + k], k);
});
test("one odd answer does not change the number", () => {
  assert.equal(A.settle([51, 53, 90, 52, 53]), 53);
  assert.equal(A.settle([5, 5, 51, 53, 52, 52, 53]), 52, "only the newest five");
  const was = { box: {} };
  assert.equal(A.fits({ count: 5, box: {} }, was, [53, 52]), false);
  assert.equal(A.fits({ count: 56, box: {} }, was, [53, 52]), true);
  assert.equal(A.fits({ count: 53, box: null }, was, [53, 52]), false, "a flower, then the whole picture");
  assert.equal(A.fits({ count: 5, box: {} }, null, []), true);
});
test("it looks only at the flower, and sees when the flower goes on", () => {
  const box = { x: 300, y: 350, w: 400, h: 300 };
  const a = A.around(box, G.SAME, 1000);
  assert.deepEqual(Object.values(a).map(Math.round), [240, 290, 520, 420]);
  const moved = A.around(box, { ...G.SAME, x: 0.1 }, 1000);
  assert.equal(Math.round(moved.x), 340);
  assert.equal(A.around(box, { ...G.SAME, x: 0.3 }, 1000), null, "no longer in the middle");
  assert.equal(A.around({ x: 20, y: 20, w: 950, h: 950 }, G.SAME, 1000), null, "fills the picture");
  assert.equal(A.spills(box, a, 1000), false);
  assert.equal(A.spills({ ...box, x: a.x }, a, 1000), true);
  assert.equal(A.spills({ x: 0, y: 10, w: 300, h: 300 }, { x: 0, y: 0, w: 400, h: 400 }, 1000), false);
  assert.equal(A.spills(box, null, 1000), false);
});
test("the thread hanging from the needle is not a new stitch", () => {
  const mark = (x, y, p) => ({ x, y, t: 0, L: 40, w: 10, p });
  const old = [0, 1, 2, 3, 4, 5].map((k) => mark(100, 100 + 12 * k, 0.84));
  const made = mark(100, 172, 0.83);
  const hanging = mark(100, 184, 0.45);
  const look = (t, marks) => ({
    t,
    marks,
    sees: (x, y) => (marks.some((m) => Math.abs(m.y - y) < 6 && Math.abs(m.x - x) < 20) ? "thread" : "cloth"),
  });
  const looks = [0, 5, 10, 15, 20, 25].map((t) =>
    look(t, [...old, ...(t >= 10 ? [made] : []), ...(t >= 20 ? [hanging] : [])]),
  );
  const late = [...old, { ...made, g: true }, { ...hanging, g: true }];
  const fresh = G.everyNew(late, looks).map((m) => m.y);
  assert.deepEqual(fresh, [172]);
});
console.log(`${n} checks passed`);
