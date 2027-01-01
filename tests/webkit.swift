// Opens one page in WebKit (the engine of Safari and of every iPhone browser) in a window nobody sees, waits until window.done, and prints what the page found.
import Cocoa
import WebKit
let a = CommandLine.arguments, page = URL(string: a[1])!, limit = Double(a[2])!, shot = a.count > 3 ? a[3] : "", size = a.count > 5 ? NSSize(width: Double(a[4])!, height: Double(a[5])!) : NSSize(width: 1100, height: 1000)
final class Log: NSObject, WKScriptMessageHandler, WKNavigationDelegate { func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { print("log:", m.body); fflush(stdout) }
  func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { print("failed:", e.localizedDescription) }
  func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { print("failed:", e.localizedDescription) } }
let app = NSApplication.shared; app.setActivationPolicy(.accessory)
let c = WKWebViewConfiguration(), log = Log(); c.websiteDataStore = .nonPersistent(); c.mediaTypesRequiringUserActionForPlayback = ProcessInfo.processInfo.environment["SILENT"] == nil ? .all : .audio
c.userContentController.add(log, name: "log"); c.userContentController.addUserScript(WKUserScript(source: "for (const k of ['error','warn']) { const o = console[k]; console[k] = (...a) => { webkit.messageHandlers.log.postMessage(k + ' ' + a.map(x => x?.stack || String(x)).join(' ').slice(0, 500)); o.apply(console, a); }; } addEventListener('error', e => webkit.messageHandlers.log.postMessage('page error ' + e.message)); addEventListener('unhandledrejection', e => webkit.messageHandlers.log.postMessage('rejection ' + (e.reason?.stack || e.reason)));", injectionTime: .atDocumentStart, forMainFrameOnly: false))
let v = WKWebView(frame: NSRect(origin: .zero, size: size), configuration: c); v.navigationDelegate = log
let s = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:"); if v.responds(to: s) { typealias F = @convention(c) (NSObject, Selector, Bool) -> Void; unsafeBitCast(v.method(for: s), to: F.self)(v, s, false) }
let w = NSWindow(contentRect: NSRect(x: -4000, y: -4000, width: size.width, height: size.height), styleMask: [.borderless], backing: .buffered, defer: false); w.contentView = v; w.ignoresMouseEvents = true; w.orderBack(nil)
let hold = ProcessInfo.processInfo.beginActivity(options: [.userInitiated], reason: "test"); let t0 = Date(); v.load(URLRequest(url: page))
func end(_ x: Int32) { if shot.isEmpty { exit(x) }; v.takeSnapshot(with: nil) { i, _ in if let t = i?.tiffRepresentation, let b = NSBitmapImageRep(data: t), let p = b.representation(using: .png, properties: [:]) { try? p.write(to: URL(fileURLWithPath: shot)) }; exit(x) } }
Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { t in v.evaluateJavaScript("JSON.stringify({ done: !!window.done, vis: document.visibilityState, out: window.out || null, sum: document.querySelector('#sum,#s')?.textContent || '' })") { r, _ in
  guard let q = (r as? String)?.data(using: .utf8), let j = try? JSONSerialization.jsonObject(with: q) as? [String: Any] else { if Date().timeIntervalSince(t0) > limit { print("no answer"); end(2) }; return }
  let done = j["done"] as? Bool ?? false; if done || Date().timeIntervalSince(t0) > limit { t.invalidate(); print(done ? "finished" : "NOT FINISHED", String(format: "after %.1f s", Date().timeIntervalSince(t0)), "page is", j["vis"] ?? ""); for o in (j["out"] as? [Any]) ?? [] { if let l = o as? [Any] { print("  ", l.map { "\($0)" }.joined(separator: "  ")) } else { print("  ", o) } }; print("SUM:", j["sum"] ?? ""); end(done ? 0 : 1) } } }
app.run(); _ = hold
