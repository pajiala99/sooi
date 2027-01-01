// With ?report in the address, every line is also sent to the server's log (python3 server.py --tests), so a
// browser that nobody is watching, such as Safari or a phone, can be tested too.
const on = new URLSearchParams(location.search).has("report");
let line = Promise.resolve();
export const report = (text) => {
  if (on)
    line = line
      .then(() => fetch("/api/report", { method: "POST", body: String(text).slice(0, 3000) }))
      .catch(() => {});
};
if (on) {
  report("START " + navigator.userAgent + (crossOriginIsolated ? " threads allowed" : " one thread"));
  addEventListener("error", (e) => report("PAGE ERROR " + e.message));
  addEventListener("unhandledrejection", (e) => report("PAGE ERROR " + (e.reason?.stack || e.reason)));
}
