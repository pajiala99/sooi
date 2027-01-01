// Takes the pictures for the README from the running app, with a Chrome without a window.
//    python3 server.py        (in another window)
//    node tools/shots.mjs     writes docs/screens/*.jpg, and the moving count.webp (needs Python with Pillow, PYTHON=/path/to/python says which)
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { fileURLToPath } from "url";
import { open, nap } from "../tests/lib/chrome.mjs";
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../docs/screens");
const site = process.env.SITE || "http://localhost:8795/";
fs.mkdirSync(out, { recursive: true });
const chrome = await open("1280,900");
const { send } = chrome;
const HELP = `const nap = (ms) => new Promise((r) => setTimeout(r, ms)), W = await import(new URL("shared/words.js", location.href)), S = await import(new URL("shared/store.js", location.href)), until = async (f, what) => { for (let i = 0; i < 250; i++) { try { const v = f(); if (v) return v; } catch {} await nap(100); } throw new Error("waited for " + what); }, busy = () => document.querySelector(".photo .busy"), counted = () => until(() => document.querySelector(".photo") && busy()?.hidden && (parseFloat(document.querySelector(".photo .pill")?.textContent) > 0 || document.querySelector(".refuse h1")), "the count"), press = async (key) => { const b = await until(() => [...document.querySelectorAll("main button, main a, .actbar button, dialog button")].find((q) => q.textContent.trim().startsWith(W.t(key)) && !q.disabled), "the button " + key); b.click(); await nap(300); };`;
const run = (code) => chrome.run(HELP + code);
const size = (width, height, mobile) =>
  send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile });
const phone = () => size(390, 844, true);
const desk = () => size(1240, 860, false);
const shot = async (name, clip) => {
  await nap(700);
  fs.writeFileSync(
    path.join(out, name + ".jpg"),
    Buffer.from(
      (
        await send("Page.captureScreenshot", {
          format: "jpeg",
          quality: 88,
          ...(clip && { clip: { ...clip, scale: 1 } }),
        })
      ).data,
      "base64",
    ),
  );
  console.log("docs/screens/" + name + ".jpg");
};
try {
  await send("Emulation.setScrollbarsHidden", { hidden: true });
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await phone();
  await send("Page.navigate", { url: site + "?nosw&db=-shots#/home" });
  await nap(2000);
  await run(
    `S.settings({ consent: true, lang: "en" }); location.hash = "#/measure/sample/0"; await nap(400); await counted(); scrollTo(0, 0);`,
  );
  await shot("count");
  await run(
    `await press("right"); const i = await until(() => document.querySelector("form.way input"), "the speed"); i.value = "5"; i.dispatchEvent(new Event("input", { bubbles: true })); await press("save"); await until(() => document.querySelector("#main").innerText.match(/\\u20b9\\s?\\d+/), "a price"); scrollTo(0, 0);`,
  );
  await shot("price");
  await run(
    `location.hash = "#/home"; await nap(300); location.hash = "#/measure/sample/3"; await nap(400); await until(() => document.querySelector(".refuse h1"), "the refusal"); scrollTo(0, 0);`,
  );
  await shot("tight");
  await desk();
  await run(
    `location.hash = "#/group"; await nap(500); await press("gSample"); await nap(600); scrollTo(0, 0);`,
  );
  await shot("group");
  // the count on the front page, frame by frame
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sooi-"));
  const times = [];
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1.5,
    mobile: false,
  });
  await send("Page.navigate", { url: site + "site/" });
  await nap(2500);
  const go = (code) => chrome.run(code);
  const clip = await go(
    `const r = document.querySelector(".figure").getBoundingClientRect(); document.querySelector("#again").hidden = true; return { x: r.x - 14, y: r.y - 14, width: r.width + 28, height: r.height + 28 };`,
  );
  const all = await go(`return document.querySelectorAll("#lines > g").length;`);
  const frame = async (n, rows, ms) => {
    await go(
      `document.querySelector("#n").textContent = ${n}; document.querySelectorAll("#lines > g").forEach((g, i) => g.classList.toggle("on", i < ${n})); [...document.querySelector("#adds").children, document.querySelector("#ask")].forEach((r, i) => { r.style.transition = "none"; r.classList.toggle("wait", i >= ${rows}); }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));`,
    );
    fs.writeFileSync(
      path.join(dir, String(times.length).padStart(3, "0") + ".png"),
      Buffer.from(
        (await send("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 1 } })).data,
        "base64",
      ),
    );
    times.push(ms);
  };
  await frame(0, 0, 700);
  for (let n = 1; n <= all; n++) await frame(n, 0, n === all ? 600 : 55);
  for (let r = 1; r <= 4; r++) await frame(all, r, r === 4 ? 6000 : 550);
  execFileSync(
    process.env.PYTHON || "python3",
    [
      "-c",
      `import sys, glob; from PIL import Image; f = [Image.open(p).convert("RGB") for p in sorted(glob.glob(sys.argv[1] + "/*.png"))]; f[0].save(sys.argv[2], save_all=True, append_images=f[1:], duration=[int(v) for v in sys.argv[3].split(",")], loop=0, quality=72, method=4)`,
      dir,
      path.join(out, "count.webp"),
      times.join(),
    ],
    { stdio: "inherit" },
  );
  console.log(
    `docs/screens/count.webp  ${times.length} frames, ${Math.round(fs.statSync(path.join(out, "count.webp")).size / 1024)} KB`,
  );
  fs.rmSync(dir, { recursive: true });
} finally {
  await chrome.close();
}
