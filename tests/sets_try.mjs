// the sets of real photos in tests/wide.html, in the test browser: node sets.mjs back sealed open round
import { open } from "./lib/chrome.mjs";
import fs from "fs";
const c = await open("1200,900");
try {
  for (const set of process.argv.slice(2)) {
    const t0 = Date.now();
    await c.send("Page.navigate", { url: "http://localhost:8795/tests/wide.html?set=" + set });
    let last = "", same = 0;
    for (let i = 0; i < 150 && same < 9; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const t = await c.run(`return document.body.innerText;`);
      if (t === last && t.length > 30) same++; else same = 0;
      last = t;
    }
    console.log("=== " + set + "  " + Math.round((Date.now() - t0) / 1000) + " s\n" + last);
  }
} finally { await c.close(); }
