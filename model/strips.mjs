// Cuts the straight strips that rows.py learns from, with the app's own code, so the small network sees in
// training exactly what it will see on the phone.
// Started by rows.py. In: length of a header, the header {w, h, ring, gaps}, the pixels (RGBA). Out: length
// of a header, the header with all walks, their strips.
import { open, strip } from "../engine/ridges.js";
import { regionFrom } from "../engine/count.js";
const parts = [];
let have = 0;
let wake = null;
process.stdin.on("data", (d) => {
  parts.push(d);
  have += d.length;
  wake?.();
});
process.stdin.on("end", () => process.exit(0));
async function take(n) {
  while (have < n) await new Promise((yes) => (wake = yes));
  const all = Buffer.concat(parts);
  parts.length = 0;
  const rest = all.subarray(n);
  if (rest.length) parts.push(rest);
  have = rest.length;
  return all.subarray(0, n);
}
for (;;) {
  const q = JSON.parse(await take((await take(4)).readUInt32LE(0)));
  const raw = await take(q.w * q.h * 4);
  const px = new Uint8ClampedArray(raw.buffer, raw.byteOffset, raw.length);
  const o = open(px, q.w, q.h, regionFrom(q.ring, q.w, q.h));
  const out = [];
  const data = [];
  for (const gap of q.gaps) {
    const l = o?.at(gap);
    if (!l) continue;
    for (const rows of l.rows) {
      if (rows.length < 14) continue;
      const s = strip(l, rows);
      out.push({
        gap,
        k: l.k,
        N: s.N,
        long: Array.from(s.long),
        mid: rows.map((p) => {
          const m = p[p.length >> 1];
          return [+(m[0] / l.k + o.box.x).toFixed(2), +(m[1] / l.k + o.box.y).toFixed(2)];
        }),
      });
      data.push(Buffer.from(s.data.buffer));
    }
  }
  const head = Buffer.from(JSON.stringify(out));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length, 0);
  process.stdout.write(Buffer.concat([size, head, ...data]));
}
