// How long does the app take on a cheap phone? This is an estimate, made on a Mac with an Apple chip. It starts
// a Chrome on the Mac's slow cores, lets its pages run only part of the time, and opens tests/phone.html in it.
//    python3 server.py --tests        then, in another window:
//    node tests/slow.mjs              about a minute
//    THREADS=2 node tests/slow.mjs    the counter uses two cores instead of four
//    node tests/slow.mjs kraken       runs Mozilla's Kraken test instead (needs the internet), to see how slow it is
//    SHARE=0.4 node tests/slow.mjs    slower still. 1 is the slow cores at full speed
// With the usual share a MacBook with an M4 needs about as long for Kraken 1.1 as a Xiaomi Redmi 13C, a phone
// that came to India in December 2023 for ₹8,999. Notebookcheck measured 2,967 ms on it.
import { spawnSync } from "child_process";
import { Worker, isMainThread, workerData } from "worker_threads";
import { fileURLToPath } from "url";
const SHARE = +process.env.SHARE || 0.55;
const STEP = 16;

// Stops the pages for a moment and lets them go on, sixty times a second. Only pages of the Chrome that this
// script started.
function brake({ pid, share, state }) {
  const pages = () =>
    spawnSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8", maxBuffer: 1e8 })
      .stdout.split("\n")
      .map((l) => l.match(/^\s*(\d+)\s+(\d+) (.*)$/))
      .filter((m) => m && +m[2] === pid && m[3].includes("--type=renderer"))
      .map((m) => +m[1]);
  const tell = (list, signal) =>
    list.filter((p) => {
      try {
        process.kill(p, signal);
        return true;
      } catch {
        return false;
      }
    });
  const open = () => Atomics.load(state, 0) === 0;
  const rest = (ms) => Atomics.wait(state, 0, 0, ms);
  let list = [];
  let t = -1e9;
  while (open()) {
    if (performance.now() - t > 1500) {
      t = performance.now();
      list = pages();
    }
    list = tell(list, "SIGSTOP");
    rest(STEP * (1 - share));
    list = tell(list, "SIGCONT");
    rest(STEP * share);
  }
  tell(pages(), "SIGCONT");
}

async function main() {
  const { open, nap } = await import("./lib/chrome.mjs");
  const kraken = process.argv[2] === "kraken";
  const c = await open("400,900", [], ["/usr/sbin/taskpolicy", "-b"]);
  const state = new Int32Array(new SharedArrayBuffer(4));
  const hand = new Worker(fileURLToPath(import.meta.url), {
    workerData: { pid: c.pid, share: SHARE, state },
  });
  const gone = new Promise((r) => hand.on("exit", r));
  const until = async (code, seconds) => {
    for (const t = Date.now(); Date.now() - t < seconds * 1000; await nap(500)) {
      const r = await c.run(code).catch(() => null);
      if (r) return r;
    }
    throw new Error("it took too long");
  };
  try {
    await c.send("Page.enable");
    // the counter takes one core less than it is told about, and four at most
    if (process.env.THREADS) {
      c.on((m) => {
        if (m.method !== "Target.attachedToTarget") return;
        const id = m.params.sessionId;
        const expression = `Object.defineProperty(navigator, "hardwareConcurrency", { get: () => ${+process.env.THREADS + 1} })`;
        c.send("Runtime.evaluate", { expression }, id).catch(() => {});
        c.send("Runtime.runIfWaitingForDebugger", {}, id).catch(() => {});
      });
      await c.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    }
    if (kraken) {
      const url = "https://mozilla.github.io/krakenbenchmark.mozilla.org/kraken-1.1/driver.html";
      await c.send("Page.navigate", { url });
      console.log(
        await until(`return (document.body.innerText.match(/Total:\\s+[\\d.]+ms.*/i) || [])[0]`, 200),
      );
      return;
    }
    const url = `http://localhost:8795/tests/phone.html?db=-slow${Date.now() % 1e6}`;
    await c.send("Page.navigate", { url });
    await until("return !!window.done", 200);
    for (const [name, ok, text] of await c.run("return window.out")) {
      console.log(`${ok === false ? "FAIL" : ok ? "pass" : "note"}  ${name}: ${text}`);
      if (ok === false) process.exitCode = 1;
    }
  } finally {
    Atomics.store(state, 0, 1);
    Atomics.notify(state, 0);
    await gone;
    await c.close();
  }
}
if (isMainThread) {
  if (process.platform !== "darwin") throw new Error("this one needs a Mac: it uses taskpolicy");
  await main();
} else brake(workerData);
