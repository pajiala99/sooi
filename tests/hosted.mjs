// The packed copy the way a visitor meets it: a plain web host with no special settings, a browser that has
// never seen it, and then no host at all.
//    python3 tools/pack.py && node tests/hosted.mjs          about half a minute. Uses its own hidden Chrome with an empty profile
//    SITE=https://your-address/ node tests/hosted.mjs         the same on the real address, once it is online. The network is then cut in the browser instead
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { open, nap } from "./lib/chrome.mjs";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
let bad = 0;
let chrome;
const say = (ok, text, more = "") => {
  if (!ok) bad++;
  console.log(ok ? "pass" : "FAIL", text, more);
};
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".mp4": "video/mp4",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain",
  ".pdf": "application/pdf",
  ".json": "application/json",
};
const host = process.env.SITE
  ? null
  : http.createServer((q, a) => {
      let f = path.join(dist, decodeURIComponent(new URL(q.url, "http://x").pathname));
      if (!f.startsWith(dist)) return a.writeHead(403).end();
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
      if (!fs.existsSync(f)) return a.writeHead(404).end();
      a.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
      fs.createReadStream(f).pipe(a);
    });
if (host) await new Promise((yes) => host.listen(0, "127.0.0.1", yes));
const front = process.env.SITE
  ? process.env.SITE.replace(/\/*$/, "/")
  : `http://localhost:${host.address().port}/`;
const site = front + "app/";
try {
  chrome = await open("390,844");
  const { port, send, on } = chrome;
  const asked = new Set();
  const errors = [];
  const run = (code) => chrome.run(HELP + " " + code);
  on((m) => {
    if (m.method === "Network.requestWillBeSent") asked.add(m.params.request.url);
    else if (m.method === "Runtime.exceptionThrown")
      errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  });
  const HELP = `const nap = (ms) => new Promise((r) => setTimeout(r, ms)), W = await import(new URL("shared/words.js", location.href)), until = async (f, what) => { for (let i = 0; i < 250; i++) { try { const v = f(); if (v) return v; } catch {} await nap(100); } throw new Error("waited for " + what); }, pic = () => document.querySelector(".photo"), pill = () => +pic()?.querySelector(".pill")?.firstChild?.textContent, no = () => document.querySelector(".refuse h1")?.textContent, counted = () => until(() => pic() && pic().querySelector(".busy").hidden && (pill() > 0 || no()), "the count"), press = async (k) => { (await until(() => [...document.querySelectorAll("button, a")].find((b) => b.getClientRects().length && !b.disabled && b.textContent.trim() === W.t(k)), k)).click(); await nap(200); };`;
  // so that the number stands at once and does not climb
  await send("Network.enable");
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await send("Page.navigate", { url: front });
  await nap(1500);
  const page = await chrome.run(
    `const nap = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 100 && document.querySelectorAll("#lines g.on line").length < 100; i++) await nap(100); const links = [...new Set([...document.querySelectorAll("a[href], img[src]")].map((e) => (e.href || e.src).split("#")[0]).filter((u) => u.startsWith(location.origin)))], bad = []; for (const u of links) if (!(await fetch(u, { method: "HEAD" })).ok) bad.push(u); return { title: document.querySelector("h1").textContent, n: +document.querySelector("#n").textContent, lines: document.querySelectorAll("#lines > g").length, tour: document.querySelectorAll('.tour a[href*="#/tour/"]').length, links: links.length, bad, wide: document.documentElement.scrollWidth - innerWidth };`,
  );
  say(
    page.title && page.n === page.lines && page.n > 40 && page.tour === 9 && page.wide <= 0,
    "the front page opens, with the flower counted and nine cards",
    `"${page.title}", ${page.n} stitches`,
  );
  say(!page.bad.length, "every link on it leads somewhere", page.bad.join(" ") || page.links + " addresses");
  await send("Page.navigate", { url: site });
  await nap(1500);
  // the app reloads itself once at this moment, which can cut the question short
  const ready = await run(
    `await until(() => navigator.serviceWorker.controller && crossOriginIsolated, "its own copy"); const k = await caches.keys(), c = await (await caches.open(k.at(-1))).keys(); return [k.join(), c.length, c.some((r) => r.url.endsWith("rows.onnx"))];`,
  ).catch(async (e) => {
    await nap(1500);
    return run(
      `const k = await caches.keys(), c = await (await caches.open(k.at(-1))).keys(); return [k.join(), c.length, c.some((r) => r.url.endsWith("rows.onnx")), crossOriginIsolated];`,
    );
  });
  say(
    ready[1] > 40 && ready[2],
    "the first visit puts the whole app on the phone, both counters too",
    `${ready[1]} files, ${ready[0]}`,
  );
  const flower = `const S = await import(new URL("shared/store.js", location.href)); S.settings({ consent: true }); location.hash = "#/measure/sample/0"; await nap(300); await counted(); return pill();`;
  const online = await run(flower);
  say(online >= 45 && online <= 58, "a sample flower is counted", online + " (50 by eye)");
  say(online === page.n, "the front page shows the same count as the app", `${page.n} and ${online}`);
  say(
    await run("return crossOriginIsolated"),
    "with more than one core" + (host ? ", although the host sets no special headers" : ""),
  );
  if (host) {
    host.closeAllConnections();
    await new Promise((yes) => host.close(yes));
  }
  await send("Network.emulateNetworkConditions", {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  });
  // the offline copy has a line of its own to the network, so that one is cut too
  for (const t of (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter(
    (q) => q.type === "service_worker",
  )) {
    const w = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((yes) => (w.onopen = yes));
    w.send(JSON.stringify({ id: 1, method: "Network.enable" }));
    w.send(
      JSON.stringify({
        id: 2,
        method: "Network.emulateNetworkConditions",
        params: { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 },
      }),
    );
    await nap(200);
  }
  say(
    await run(
      `return fetch("not-there-" + Date.now()).then((r) => r.status >= 500 || r.type === "error", () => true);`,
    ),
    "the network is really cut",
  );
  await run(`location.hash = "#/home"; await nap(300);`);
  await send("Page.reload");
  await nap(2500);
  const title = await run(
    `return (await until(() => document.querySelector("#main h1"), "the first screen")).textContent;`,
  );
  say(
    !!title && (await run("return !!navigator.serviceWorker.controller")),
    "without any network it still opens",
    title,
  );
  const off = await run(flower);
  say(off === online, "and counts the same flower", off);
  say(
    !!(await run(
      `await press("right"); await until(() => document.querySelector("form.way input"), "the speed"); const i = document.querySelector("form.way input"); i.value = "5"; i.dispatchEvent(new Event("input", { bubbles: true })); await press("save"); return (await until(() => document.querySelector("#main").innerText.match(/\\u20b9\\s?\\d+/), "a price"))[0];`,
    )),
    "and gives a price",
  );
  say(
    await run(
      `location.hash = "#/measure/sample/3"; await nap(300); await counted(); return no() === W.t("tightTitle");`,
    ),
    "and refuses the flower that is too tight",
  );
  const S = JSON.parse(fs.readFileSync(path.join(root, "tests/satin.json")));
  const b64 = fs.readFileSync(path.join(root, "tests/satin.jpg")).toString("base64");
  const petal =
    await run(`location.hash = "#/home"; await nap(300); location.hash = "#/measure"; await nap(300); const input = await until(() => [...document.querySelectorAll("input[type=file]")].at(0), "the photo button"), dt = new DataTransfer(); dt.items.add(new File([Uint8Array.from(atob("${b64}"), (c) => c.charCodeAt(0))], "satin.jpg", { type: "image/jpeg" })); input.files = dt.files; input.dispatchEvent(new Event("change")); await nap(300); await counted(); HTMLCanvasElement.prototype.setPointerCapture = () => {};
    const c = pic().querySelector("canvas"), r = c.getBoundingClientRect(), at = ${JSON.stringify(S.ring)}.map((q) => pic().board.where(...q)), go = (t, [x, y]) => c.dispatchEvent(new PointerEvent(t, { pointerId: 1, isPrimary: true, bubbles: true, button: 0, clientX: r.left + x, clientY: r.top + y })); go("pointerdown", at[0]); at.forEach((q) => go("pointermove", q)); go("pointerup", at.at(-1)); await nap(200); await counted(); return [pill(), document.querySelector("#main").innerText.includes(W.t("perLines"))];`);
  say(
    Math.abs(petal[0] / S.true - 1) < 0.12 && petal[1],
    "and counts a petal of satin stitch thread by thread, with a line drawn around it",
    `${petal[0]} of ${S.true}`,
  );
  const speed = await run(
    `location.hash = "#/speed"; await nap(300); await press("sampleVideo"); return parseFloat((await until(() => document.querySelector(".photo") && document.querySelector(".bigfig"), "the speed from the video")).textContent);`,
  );
  say(Math.abs(speed - 5) <= 0.75, "and reads the drawn video", speed + " a minute (5 is right)");
  const far = [...asked].filter((u) => /^https?:/.test(u) && !u.startsWith(front));
  say(!far.length, "in all that time nothing was asked from any other address", far.join(" "));
  say(!errors.length, "no errors", errors.join(" | ").slice(0, 300));
} catch (e) {
  say(false, e.message);
} finally {
  await chrome?.close();
  host?.close();
}
process.exit(bad ? 1 : 0);
