// Takes what the front page shows from the running app: the lines on the first flower and a picture of each
// step.
//    python3 server.py        (in another window)
//    node tools/front.mjs     writes site/flower.json, site/pics/*.jpg and site/share.jpg, in about 20 seconds
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { open, nap } from "../tests/lib/chrome.mjs";
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../site");
const base = process.env.SITE || "http://localhost:8795/";
fs.mkdirSync(path.join(out, "pics"), { recursive: true });
const chrome = await open("1280,900");
const { send } = chrome;
const HELP = `const nap = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, what) => { for (let i = 0; i < 300; i++) { try { const v = f(); if (v) return v; } catch {} await nap(100); } throw new Error("waited for " + what); }, $ = (s) => document.querySelector(s), counted = () => until(() => $(".photo .busy")?.hidden && (parseFloat($(".photo .pill")?.textContent) > 0 || $(".refuse h1")), "the count"), box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; }, open = async (to) => { location.hash = "#/home"; await nap(250); location.hash = "#/" + to; await nap(300); };`;
const run = (code) => chrome.run(HELP + code);
const size = (width, height, mobile) =>
  send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile });
// four to three, with a margin
const shot = async (name, clip, wide = 760) => {
  await nap(500);
  const file = path.join(out, name);
  const scale = wide / clip.width / 2;
  fs.writeFileSync(
    file,
    Buffer.from(
      (
        await send("Page.captureScreenshot", {
          format: "jpeg",
          quality: 82,
          captureBeyondViewport: true,
          clip: { ...clip, scale },
        })
      ).data,
      "base64",
    ),
  );
  console.log(`site/${name}  ${Math.round(fs.statSync(file).size / 1024)} KB`);
};
const cut = (b, m = 16) => {
  const c = { x: b.x - m, y: b.y - m, width: b.width + 2 * m };
  return { ...c, height: c.width * 0.75 };
};
try {
  // tall, so that a photo fills its frame
  await send("Emulation.setScrollbarsHidden", { hidden: true });
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await size(760, 1600, false);
  await send("Page.navigate", { url: base + "?nosw&db=-front#/home" });
  await nap(1800);
  await run(
    `const S = await import(new URL("shared/store.js", location.href)); S.settings({ consent: true, lang: "en" }); document.head.append(Object.assign(document.createElement("style"), { textContent: ".photo .zoom,.photo .pill{display:none!important}.photo{border-radius:0!important}" }));`,
  );
  const f = await run(
    `await open("measure/sample/0"); await counted(); const p = $(".photo").board, r = (v) => Math.round(v * 10) / 10; return { w: p.photo.width, h: p.photo.height, marks: p.marks.map((m) => [r(m.x), r(m.y), Math.round(m.t * 1000) / 1000, r(m.L), r(m.w)]) };`,
  );
  const data = { w: f.w, h: f.h, marks: f.marks };
  await shot("pics/count.jpg", await run(`return box($(".photo"));`));
  await shot(
    "pics/speed.jpg",
    await run(
      `await open("speed/sample"); await until(() => $(".beats"), "the video"); return box($(".photo"));`,
    ),
  );
  data.beats = await run(
    `return $(".photo").board.marks.filter((m) => m.g && m.at != null).map((m) => Math.round(m.at * 10) / 10).sort((a, b) => a - b);`,
  );
  await shot(
    "pics/tight.jpg",
    await run(`await open("measure/sample/3"); await counted(); return box($(".photo"));`),
  );
  for (const [n, name] of [
    ["back", "back"],
    [4, "satin"],
  ])
    await shot(
      `pics/${name}.jpg`,
      await run(
        `await open("measure/sample/${n}"); await counted(); const { SAMPLES, BACK } = await import(new URL("samples/index.js", location.href)), before = $(".photo .pill").textContent; dispatchEvent(new CustomEvent("sooi-draw", { detail: ("${n}" === "back" ? BACK : SAMPLES[4]).ring })); await until(() => $(".photo .pill").textContent !== before && $(".photo .busy").hidden, "the part"); await nap(400); return box($(".photo"));`,
      ),
    );
  await size(390, 844, true);
  await shot(
    "pics/price.jpg",
    cut(await run(`await open("measure/try/price"); return box(await until(() => $(".ask"), "the price"));`)),
  );
  await shot(
    "pics/proof.jpg",
    cut(
      await run(
        `await open("measure/try/proof"); await until(() => $("img.proofpic")?.naturalWidth, "the picture"); return box($("img.proofpic"));`,
      ),
      0,
    ),
  );
  Object.assign(
    data,
    await run(
      `const S = await import(new URL("shared/store.js", location.href)), q = (await S.all("flowers"))[0]; return { count: q.count, second: q.second, perMin: q.speed.perMin, minutes: q.minutes, ask: q.ask };`,
    ),
  );
  fs.writeFileSync(path.join(out, "flower.json"), JSON.stringify(data));
  console.log(
    `site/flower.json  ${data.count} stitches, ${data.second} by the second count, ${data.beats.length} on the video, ask ${data.ask}`,
  );
  await shot(
    "pics/group.jpg",
    cut(
      await run(`await open("group/sample"); return box(await until(() => $(".worklist"), "the orders"));`),
    ),
  );
  await shot(
    "pics/own.jpg",
    cut(
      await run(
        `await open("measure"); await until(() => $(".tips"), "the photo step"); return box($(".pagehead"));`,
      ),
    ),
  );
  if (fs.existsSync(path.join(out, "index.html"))) {
    await size(1200, 630, false);
    await send("Page.navigate", { url: base + "site/?share" });
    await nap(1800);
    await shot("share.jpg", { x: 0, y: 0, width: 1200, height: 630 }, 1200);
  }
} finally {
  await chrome.close();
}
