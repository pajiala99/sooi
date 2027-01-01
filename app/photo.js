// Opening photos, keeping a smaller copy, and making small pictures for the lists.
const canvas = (w, h) =>
  Object.assign(document.createElement("canvas"), {
    width: Math.max(1, Math.round(w)),
    height: Math.max(1, Math.round(h)),
  });
export function shrinkTo(src, w, h, most) {
  const k = Math.min(1, most / Math.max(w, h));
  const c = canvas(w * k, h * k);
  const x = c.getContext("2d", { willReadFrequently: true });
  x.imageSmoothingQuality = "high";
  x.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
// a File, Blob or address, turned the right way up
export async function openPhoto(file, most = 2200) {
  const blob = typeof file === "string" ? await (await fetch(file)).blob() : file;
  let im = null;
  try {
    im = await createImageBitmap(blob);
  } catch {
    const u = URL.createObjectURL(blob);
    const e = new Image();
    e.src = u;
    await e.decode();
    im = e;
    im.off = () => URL.revokeObjectURL(u);
  }
  const w = im.naturalWidth || im.width;
  const h = im.naturalHeight || im.height;
  if (!w || !h) throw new Error("empty photo");
  const c = shrinkTo(im, w, h, most);
  im.close?.();
  im.off?.();
  return c;
}
// which sentence to show when a photo does not open
export const whyShut = (file) =>
  /\.hei[cf]$/i.test(file?.name || "") || /hei[cf]/i.test(file?.type || "") ? "badHeic" : "badPhoto";
export const toBlob = (c, q = 0.88) =>
  new Promise((yes, no) =>
    c.toBlob((b) => (b ? yes(b) : no(new Error("could not save the photo"))), "image/jpeg", q),
  );
// the one way a stitch is drawn on a photo, on screen and on paper
export function strokes(
  x,
  ms,
  k = 1,
  { ink = "#fff", edge = "rgba(20,14,12,.6)", gold = "#FFC94D", thick = 1 } = {},
) {
  x.lineCap = "round";
  for (const pass of [0, 1])
    for (const m of ms) {
      const w = Math.max(1.7, Math.min(5.5, m.w * k * 0.2)) * thick;
      const r = m.L * 0.4;
      const c = Math.cos(m.t) * r;
      const s = Math.sin(m.t) * r;
      x.lineWidth = pass ? w : w + 2.2 * thick;
      x.strokeStyle = pass ? (m.g ? gold : ink) : edge;
      x.beginPath();
      if (m.dot) {
        x.arc(m.x * k, m.y * k, w * 1.5, 0, 7);
        pass ? ((x.fillStyle = x.strokeStyle), x.fill()) : x.stroke();
        continue;
      }
      x.moveTo((m.x - c) * k, (m.y - s) * k);
      x.lineTo((m.x + c) * k, (m.y + s) * k);
      x.stroke();
    }
}
// a small square around the flower, for the lists
export function thumb(photo, box, ms = [], size = 132) {
  const b = box || { x: 0, y: 0, w: photo.width, h: photo.height };
  const side = Math.min(Math.max(b.w, b.h) * 1.08, Math.max(photo.width, photo.height));
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const c = canvas(size, size);
  const x = c.getContext("2d");
  const k = size / side;
  x.fillStyle = "#F0EDE8";
  x.fillRect(0, 0, size, size);
  x.imageSmoothingQuality = "high";
  x.translate(size / 2 - cx * k, size / 2 - cy * k);
  x.drawImage(photo, 0, 0, photo.width * k, photo.height * k);
  strokes(x, ms, k, { thick: 0.55 });
  return c.toDataURL("image/jpeg", 0.82);
}

// A dark see-through sheet over everything outside the chosen flower. The region is a coarse grid, so its
// edge is softened, or it would show as steps.
export function veil({ W, H, data }, dark) {
  const d = document.createElement("canvas");
  d.width = W;
  d.height = H;
  const q = d.getContext("2d");
  const im = q.createImageData(W, H);
  let a = Float32Array.from(data, (v) => (v ? 0 : dark));
  for (let k = 0; k < 2; k++) {
    const b = new Float32Array(a.length);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let s = 0;
        let n = 0;
        for (let j = Math.max(0, y - 1); j <= Math.min(H - 1, y + 1); j++)
          for (let i = Math.max(0, x - 1); i <= Math.min(W - 1, x + 1); i++) {
            s += a[j * W + i];
            n++;
          }
        b[y * W + x] = s / n;
      }
    a = b;
  }
  for (let i = 0; i < a.length; i++) {
    im.data[i * 4] = 24;
    im.data[i * 4 + 1] = 16;
    im.data[i * 4 + 2] = 14;
    im.data[i * 4 + 3] = a[i];
  }
  q.putImageData(im, 0, 0);
  return d;
}
