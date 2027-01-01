// Starts a Chrome without a window and an empty profile, and talks to it. Needs nothing installed but Chrome
// and Node.
//    CHROME=/path/to/chrome        to use another one than the usual places below
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
const PLACES = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
];
export const CHROME = process.env.CHROME || PLACES.find((p) => fs.existsSync(p)) || "google-chrome";
export const nap = (ms) => new Promise((r) => setTimeout(r, ms));

// before: a program that starts Chrome in its own way, with its words
export async function open(size = "1280,900", more = [], before = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sooi-"));
  const file = path.join(dir, "DevToolsActivePort");
  const listen = [];
  const wait = new Map();
  let n = 0;
  let ws;
  const [first, ...rest] = [...before, CHROME];
  const child = spawn(
    first,
    [
      ...rest,
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${dir}`,
      "--no-first-run",
      `--window-size=${size}`,
      ...more,
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  const close = async () => {
    ws?.close();
    child.kill();
    await nap(400);
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  };
  try {
    child.on("error", () => {});
    for (let i = 0; i < 150 && !fs.existsSync(file); i++) await nap(100);
    if (!fs.existsSync(file))
      throw new Error("Chrome did not start. Is it installed? CHROME=/path/to/chrome says where it is");
    const port = fs.readFileSync(file, "utf8").split("\n")[0];
    const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(
      (p) => p.type === "page",
    );
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((yes, no) => {
      ws.onopen = yes;
      ws.onerror = () => no(new Error("no way into Chrome"));
    });
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      const w = wait.get(m.id);
      if (w) {
        wait.delete(m.id);
        m.error ? w[1](new Error(m.error.message)) : w[0](m.result);
      } else for (const f of listen) f(m);
    };
    const send = (method, params = {}, sessionId) =>
      new Promise((yes, no) => {
        wait.set(++n, [yes, no]);
        ws.send(JSON.stringify({ id: n, method, params, sessionId }));
      });
    // runs code in the page and hands back what it returns
    const run = async (code) => {
      const r = await send("Runtime.evaluate", {
        expression: `(async () => { ${code} })()`,
        awaitPromise: true,
        returnByValue: true,
      });
      if (r.exceptionDetails)
        throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    return { port, pid: child.pid, send, run, close, on: (f) => listen.push(f) };
  } catch (e) {
    await close();
    throw e;
  }
}
