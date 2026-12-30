// Reads a sewing video in two passes. First it looks at a few pictures from the first seconds and a few from the last, lays them over each other
// by the stitches, and finds the ones that were bare cloth at the start. Then it looks at a few pictures in between to see when each one appeared.
// Her speed comes from the time between stitches, not from the length of the video: at 5 a minute, one stitch cut off at the end would otherwise change the price by a fifth.
import { count } from "./counter.js";
import { lab, unlike, mean, median } from "./count.js";
import { align, back, moveMark, join, newStitches, everyNew, appeared, readable, SAME } from "./align.js";
const LOOKS = 5, BETWEEN = 12, FINER = 2, SIDE = 1280, SHORT = 20, THR = 0.4, STOP = Symbol("stopped");
const once = (el, ev, ms = 15000) => new Promise((yes, no) => { const off = () => { el.removeEventListener(ev, good); el.removeEventListener("error", bad); clearTimeout(t); }, good = () => { off(); yes(); }, bad = () => { off(); no(new Error("video")); }, t = setTimeout(() => { off(); no(new Error("video took too long")); }, ms); el.addEventListener(ev, good); el.addEventListener("error", bad); });
// Safari says "seeked" before the first picture of a video is there, and hands over a blank one. So the browser is asked to tell when the new picture shows. It must be asked before the jump.
// A slow phone gets up to a second for it. A page that nobody looks at is never told, so after two silent jumps there is only a short wait.
let silent = 0;
const jump = async (v, to) => { let told = false; const shown = new Promise((r) => { v.requestVideoFrameCallback?.(() => { told = true; r(); }); setTimeout(r, v.requestVideoFrameCallback && !document.hidden && silent < 2 ? 1000 : 60); }), there = once(v, "seeked"); v.currentTime = to; await there; await shown; silent = told ? 0 : silent + 1; };

export async function readVideo(src, step = () => {}, stop = () => false, { thr = THR, want = 8.5, watch } = {}) {
  // a sample is fetched whole first, because a plain server can't jump to its end
  const file = typeof src === "string" ? await (await fetch(src)).blob() : src, url = URL.createObjectURL(file), v = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto" }); v.src = url;
  try {
    if (v.readyState < 1) await once(v, "loadedmetadata"); if (!Number.isFinite(v.duration)) { v.currentTime = 1e7; await once(v, "durationchange"); }   // recordings made in a browser don't say how long they are
    const D = v.duration, span = Math.min(6, D * 0.12), k = Math.min(1, SIDE / Math.max(v.videoWidth, v.videoHeight)), total = 2 * LOOKS + BETWEEN + 2 * FINER; if (!(D >= SHORT)) return { why: "short", seconds: D || 0 };
    let from = 0, done = 0, best = null;
    const look = async (t) => {
      if (stop()) throw STOP; step(++done, total); const to = Math.min(Math.max(0, t), D - 0.05); if (Math.abs(v.currentTime - to) > 0.001) await jump(v, to);
      const c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k); const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(v, 0, 0, c.width, c.height);
      const r = await count(c, { maps: true, from, thr }); if (r.marks.length >= 5 && r.width) from = (r.scale * want) / r.width; return { c, x, r, t: to };
    };
    const lay = (l) => { l.T = l === best ? SAME : align(l.r.marks, best.r.marks, Math.max(best.c.width, best.c.height)); if (l.T) prepare(l, best); return l; }, a = [], b = [];
    for (let i = 0; i < LOOKS; i++) a.push(await look(0.1 + (span * i) / (LOOKS - 1))); for (let i = 0; i < LOOKS; i++) b.push(await look(D - 0.15 - span + (span * i) / (LOOKS - 1)));
    best = b.reduce((p, q) => (q.r.marks.length > p.r.marks.length ? q : p)); if (best.r.marks.length < 5) return { why: "none", seconds: D };
    const A = a.map(lay).filter((l) => l.T), B = b.map(lay).filter((l) => l.T); if (A.length < 2 || B.length < 2) return { why: "moved", seconds: D };
    let late = join(B); const { unsure } = newStitches(join(A), late, A, B), t0 = mean(A.map((l) => l.t)), t1 = mean(B.map((l) => l.t)), mid = []; let mine = late.filter((m) => m.g);
    if (mine.length) {
      const lo = a[LOOKS - 1].t, hi = b[0].t; for (let i = 1; i <= BETWEEN; i++) { const l = lay(await look(lo + ((hi - lo) * i) / (BETWEEN + 1))); if (l.T) mid.push(l); }
      const looks = [...A, ...mid, ...B].sort((p, q) => p.t - q.t), when = (m) => { const w = appeared(m, looks); m.at = w ? (w[0] + w[1]) / 2 : null; m.in = w; }; mine = everyNew(late, looks); late = [...late.filter((m) => !m.g), ...mine]; mine.forEach(when); watch?.({ looks, late, mine });      // the test page draws these
      // the first and the last one set the speed, so their moment is looked up more closely
      for (const pickOne of [(p, q) => (q.at < p.at ? q : p), (p, q) => (q.at > p.at ? q : p)]) for (let i = 0; i < FINER; i++) { const some = mine.filter((m) => m.at != null); if (some.length < 2) break; const m = some.reduce(pickOne); if (m.in[1] - m.in[0] < 0.8) break; const l = lay(await look((m.in[0] + m.in[1]) / 2)); if (l.T) { looks.push(l); looks.sort((p, q) => p.t - q.t); mine.forEach(when); } }
    }
    if (!readable([...A, ...mid, ...B])) return { why: "unclear", seconds: D };
    if (mine.length > 1) for (const m of mine) if (m.at == null) { m.g = false; m.lone = true; }   // never seen to appear: a line on a finger, not a stitch
    for (const m of late) { delete m.votes; delete m.in; }
    return { photo: best.c, marks: late.filter((m) => !m.lone && m.x > 0 && m.y > 0 && m.x < best.c.width && m.y < best.c.height), fresh: late.filter((m) => m.g).length, unsure, seconds: t1 - t0, length: D, used: A.length + B.length + mid.length };
  } catch (e) { if (e === STOP) return null; throw e; } finally { v.removeAttribute("src"); v.load(); URL.revokeObjectURL(url); }
}
// Seconds for one stitch. With three or more it is the time from the first to the last, shared out; with fewer, all the time there was.
export function pace(marks, seconds) { const g = marks.filter((m) => m.g), at = g.map((m) => m.at).filter((v) => v != null).sort((p, q) => p - q), run = at.length > 1 ? at[at.length - 1] - at[0] : 0; if (!g.length) return null; return g.length >= 3 && run > 5 ? run / (g.length - 1) : seconds / g.length; }

// Tells what one look shows at a place of the best picture: thread, bare cloth, or something in the way (a hand, the needle).
function prepare(l, best) {
  const { r, x, T } = l, th = r.thread, px = x.getImageData(0, 0, l.c.width, l.c.height).data, W = l.c.width, H = l.c.height, cloth = r.cloth || best.r.cloth; l.marks = r.marks.map((m) => moveMark(T, m));
  l.sees = (X, Y) => { const [u, v] = back(T, X, Y); if (u < 3 || v < 3 || u > W - 3 || v > H - 3) return "hidden"; const a = Math.min(th.W - 1, Math.floor(u * th.s)), b = Math.min(th.H - 1, Math.floor(v * th.s)); if (th.data[b * th.W + a] > 128) return "thread"; if (!cloth) return "cloth"; let R = 0, G = 0, B = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const k = ((Math.round(v) + j) * W + Math.round(u) + i) * 4; R += px[k]; G += px[k + 1]; B += px[k + 2]; } return unlike(lab(R / 25, G / 25, B / 25), cloth) < 24 ? "cloth" : "hidden"; };
}
