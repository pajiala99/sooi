// Keeps a full copy of the app on the phone, so counting, prices and papers all work with no internet.
// The list and the name below are written by tools/offline.py. Run it after changing any file: a new name
// makes every phone fetch the new copy.
const NAME = "sooi-452444582a7a";
const FILES = [
  "vendor/ort-wasm-simd-threaded.wasm",
  "engine/model/counter.onnx",
  "index.html",
  "shared/sooi.css",
  "app/main.js",
  "shared/ui.js",
  "shared/words.js",
  "shared/store.js",
  "app/aloud.js",
  "shared/say.js",
  "app/tour.js",
  "samples/index.js",
  "app/measure.js",
  "shared/price.js",
  "engine/counter.js",
  "engine/count.js",
  "app/photo.js",
  "app/board.js",
  "app/common.js",
  "app/speed.js",
  "app/home.js",
  "engine/counter.worker.js",
  "vendor/ort.wasm.min.js",
  "vendor/ort-wasm-simd-threaded.mjs",
  "samples/flower-1.jpg",
  "shared/fonts/inter.woff2",
  "shared/fonts/newsreader.woff2",
  "app/group.js",
  "app/how.js",
  "app/live.js",
  "app/more.js",
  "app/papers.js",
  "app/settings.js",
  "app/test.js",
  "app/video.js",
  "app/work.js",
  "engine/aim.js",
  "engine/align.js",
  "engine/model/rows.onnx",
  "engine/ridges.js",
  "engine/video.js",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-mask.png",
  "icons/icon.svg",
  "manifest.webmanifest",
  "samples/back.jpg",
  "samples/cloth.jpg",
  "samples/daisy.jpg",
  "samples/flower-2.jpg",
  "samples/sewing.mp4",
  "samples/tight.jpg",
  "shared/map.js",
  "tag/index.html",
  "tag/tag.js",
  "vendor/qrcode.js",
];
const FIRST = 27;
/* end of list */
const here = new URL("./", self.location.href).href;
// Threads need these two headers. A plain web host doesn't send them, so this copy adds them.
const sealed = (r) => {
  if (!r || r.status === 0 || r.type === "opaque") return r;
  const h = new Headers(r.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Embedder-Policy", "require-corp");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};

// Six files at a time. What the first count needs comes first, so that a visitor who starts at once doesn't
// wait for the samples. "no-cache" asks the host whether a file is still the same, and doesn't load it twice
// if it is.
const take = async (c, list) => {
  const left = [...list];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let f; (f = left.shift());) {
        const r = await fetch(here + f, { cache: "no-cache" });
        if (!r.ok) throw new Error(f + " " + r.status);
        await c.put(here + f, r);
      }
    }),
  );
};
self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      const c = await caches.open(NAME);
      await take(c, FILES.slice(0, FIRST));
      await take(c, FILES.slice(FIRST));
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith("sooi-") && k !== NAME) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    e.request.method !== "GET" ||
    !u.href.startsWith(here) ||
    u.pathname.includes("/api/") ||
    u.pathname.includes("/tests/") ||
    u.pathname.includes("/data/")
  )
    return;
  e.respondWith(
    (async () => {
      let k = u.origin + u.pathname;
      if (k.endsWith("/")) k += "index.html";
      const c = await caches.open(NAME);
      const had = await c.match(k);
      if (had) return sealed(had);
      try {
        return sealed(await fetch(e.request));
      } catch (err) {
        if (e.request.mode === "navigate") {
          const home = await c.match(here + "index.html");
          if (home) return sealed(home);
        }
        throw err;
      }
    })(),
  );
});
