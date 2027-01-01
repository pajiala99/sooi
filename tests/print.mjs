// Prints the exporter's record and a sheet of tags to PDF with a hidden Chrome, the way the Print button
// does, and counts the pages.
//    python3 server.py        (in another window)
//    node tests/print.mjs [en|hi]     writes results/record-en.pdf, results/tags-en.pdf and results/proof-en.jpg
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { open, nap } from "./lib/chrome.mjs";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "results");
const lang = process.argv[2] === "hi" ? "hi" : "en";
const site = process.env.SITE || "http://localhost:8795/";
let bad = 0;
let chrome;
const say = (ok, text, more = "") => {
  if (!ok) bad++;
  console.log(ok ? "pass" : "FAIL", text, more);
};
try {
  chrome = await open();
  const { send, run } = chrome;
  fs.mkdirSync(out, { recursive: true });
  await send("Page.navigate", { url: site + "?nosw&db=-print#/home" });
  await nap(2500);
  const id = await run(`
    const nap = (ms) => new Promise((r) => setTimeout(r, ms)), W = await import(new URL("shared/words.js", location.href)), S = await import(new URL("shared/store.js", location.href)); S.settings({ lang: "${lang}", consent: true, name: "Test Name With A Long Surname", place: "Tripuri Town, Patiala" }); W.setLang("${lang}");
    const press = async (key) => { for (let i = 0; i < 80; i++) { const b = [...document.querySelectorAll("main button, main a, .actbar button")].find((q) => q.textContent.trim().startsWith(W.t(key)) && !q.disabled); if (b) { b.click(); await nap(400); return; } await nap(200); } throw new Error("no button " + W.t(key)); };
    location.hash = "#/measure/sample/0"; for (let i = 0; i < 100 && !document.querySelector(".bigfig"); i++) await nap(200); await press("right");
    for (let i = 0; i < 50 && !document.querySelector("form.way input"); i++) await nap(200); const v = document.querySelector("form.way input"); v.value = "5"; v.dispatchEvent(new Event("input", { bubbles: true })); await press("save"); await nap(600);
    const many = [...document.querySelectorAll("main label")].find((l) => l.textContent.includes(W.t("wholeLabel")))?.querySelector("input") || [...document.querySelectorAll("main input")].find((i) => i.labels?.[0]?.textContent.includes(W.t("wholeLabel"))); if (many) { many.value = "42"; many.dispatchEvent(new Event("input", { bubbles: true })); }
    await press("keepProof"); await nap(1200); return location.hash.split("/").pop();`);
  say(!!id, "a sample flower is measured and saved");
  const jpg = await run(
    `const b = await (await fetch(document.querySelector("img.proofpic").src)).arrayBuffer(); let s = ""; new Uint8Array(b).forEach((v) => (s += String.fromCharCode(v))); return btoa(s);`,
  );
  fs.writeFileSync(path.join(out, `proof-${lang}.jpg`), Buffer.from(jpg, "base64"));
  say(jpg.length > 1e5, "the picture for the trader is made");
  for (const [kind, name] of [
    ["record", "record"],
    ["tag", "tags"],
  ]) {
    await run(
      `location.hash = "#/paper/${kind}/${id}"; await new Promise((r) => setTimeout(r, 1500)); ${kind === "tag" ? `const i = document.querySelector("main input[type=number], main input[inputmode=numeric]"); if (i) { i.value = "6"; i.dispatchEvent(new Event("input", { bubbles: true })); i.dispatchEvent(new Event("change", { bubbles: true })); } await new Promise((r) => setTimeout(r, 600));` : ""} await document.fonts.ready; return 1;`,
    );
    const pdf = path.join(out, `${name}-${lang}.pdf`);
    fs.writeFileSync(
      pdf,
      Buffer.from(
        (
          await send("Page.printToPDF", {
            printBackground: false,
            preferCSSPageSize: true,
            paperWidth: 8.27,
            paperHeight: 11.69,
          })
        ).data,
        "base64",
      ),
    );
    const pages = (fs.readFileSync(pdf, "latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    say(pages === 1, `${name}: one A4 page`, pages + " page(s), " + path.relative(root, pdf));
  }
} catch (e) {
  say(false, e.message);
} finally {
  await chrome?.close();
}
process.exit(bad ? 1 : 0);
