// What the pages call. count(photo) sends the pixels to the worker and gives back the marks, the count and
// whether to trust it.
// change this whenever the model or the rules change. It is written into everything a phone hands over
export const VERSION = "11";
let worker = null;
let next = 1;
const open = new Map();

function start() {
  if (worker) return worker;
  worker = new Worker(new URL("./counter.worker.js", import.meta.url));
  worker.onmessage = ({ data }) => {
    const q = open.get(data.id);
    if (!q) return;
    if (data.look) return q.look?.(data.look);
    open.delete(data.id);
    data.fail ? q.no(new Error(data.fail)) : q.yes(data.done);
  };
  worker.onerror = (e) => {
    const why = new Error(e.message || "The counter could not start");
    for (const q of open.values()) q.no(why);
    open.clear();
    worker = null;
  };
  return worker;
}
const ask = (msg, give, look) =>
  new Promise((yes, no) => {
    const id = next++;
    open.set(id, { yes, no, look });
    start().postMessage({ id, ...msg }, give || []);
  });

export const warm = () => ask({ warm: true });

// photo: a canvas. area: {x, y, w, h} to count in (default: all of it). region: the chosen flower, from
// regionOf() or regionFrom(). middle: for the live camera. "one" counts the flower nearest the middle and says
// where it is (box), "all" counts everything. from, want: closer(the first count), for the second one.
export async function count(
  photo,
  { area, region = null, from = 0, want, maps = false, middle = "", thr, look } = {},
) {
  const b = area || { x: 0, y: 0, w: photo.width, h: photo.height };
  const x = Math.max(0, Math.floor(b.x));
  const y = Math.max(0, Math.floor(b.y));
  const w = Math.min(photo.width - x, Math.ceil(b.w));
  const h = Math.min(photo.height - y, Math.ceil(b.h));
  const px = photo.getContext("2d", { willReadFrequently: true }).getImageData(x, y, w, h).data.buffer;
  return ask({ px, w, h, box: { x, y }, region, from, want, maps, middle, thr }, [px], look);
}

// A box with some room around it, for a closer second look at one flower.
export function around(b, photo, room = 0.1) {
  const r = room * Math.max(b.w, b.h) + 8;
  const x = Math.max(0, b.x - r);
  const y = Math.max(0, b.y - r);
  return { x, y, w: Math.min(photo.width, b.x + b.w + r) - x, h: Math.min(photo.height, b.y + b.h + r) - y };
}
