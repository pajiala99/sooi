// Clicks through the whole app (tests/app.html) in a Chrome without a window, and says what failed.
//    python3 server.py --tests        (in another window)
//    node tests/app.mjs                 all parts, two at a time, about a minute and a half. JOBS=1 is slower and cooler
//    node tests/app.mjs side,parts      only these parts, every line of them
import { open, nap } from "./lib/chrome.mjs";
const only = process.argv[2];
const site = process.env.SITE || "http://localhost:8795/";
const list = only
  ? [only]
  : [
      "side,parts",
      "refuse,long",
      "first,count,price",
      "speed,group,test",
      "papers,back",
      "settings,pages,hindi",
      "aloud",
      "live",
      "tour",
    ];
const left = [...list];
const done = [];
let names = [];
async function run(part) {
  const t0 = Date.now();
  let chrome;
  try {
    chrome = await open("1400,960");
    const { send } = chrome;
    const ask = async (expression) =>
      (await send("Runtime.evaluate", { expression, returnByValue: true })).result.value;
    await send("Page.navigate", { url: `${site}tests/app.html?only=${part}` });
    let r = null;
    while (!(r = await ask("window.done ? { out, names } : null").catch(() => null))) {
      if (Date.now() - t0 > 42e4) {
        r = { out: [[false, part + " did not finish in seven minutes"]], names: [] };
        break;
      }
      await nap(400);
    }
    if (r.names.length) names = r.names;
    done.push(...r.out);
    const checks = r.out.filter((o) => o[0] !== null);
    const bad = checks.filter((o) => !o[0]);
    console.log(
      `${bad.length ? "FAIL" : "pass"} ${part}: ${checks.length - bad.length} of ${checks.length}, ${Math.round((Date.now() - t0) / 1000)} s`,
    );
    for (const o of only ? r.out : bad)
      console.log(
        "    " +
          (o[0] === null
            ? "---- " + o.slice(1).join(" ")
            : (o[0] ? "pass " : "FAIL ") + o.slice(1).join("   ")),
      );
  } catch (e) {
    done.push([false, part, e.message]);
    console.log("FAIL", part, e.message);
  } finally {
    await chrome?.close();
  }
}
await Promise.all(
  Array.from({ length: +process.env.JOBS || 2 }, async () => {
    for (let p; (p = left.shift());) await run(p);
  }),
);
const lost = only ? [] : names.filter((p) => !list.join().split(",").includes(p));
const checks = done.filter((o) => o[0] !== null);
const bad = checks.filter((o) => !o[0]).length;
if (lost.length || !names.length)
  console.log("FAIL these parts were not run:", lost.join(", ") || "none was");
console.log(`${checks.length - bad} passed, ${bad} failed`);
process.exit(bad || lost.length || !names.length ? 1 : 0);
