// The live camera: it counts while she aims, lays the lines on the cloth, and says what to do next. Nothing is
// recorded, and nothing is kept until she takes the photo. The sums behind it are in engine/aim.js.
import { h, icon, btn } from "../shared/ui.js";
import { t } from "../shared/words.js";
import { price, rs } from "../shared/price.js";
import { count, warm } from "../engine/counter.js";
import { SAME } from "../engine/align.js";
import {
  N,
  AIM,
  grey,
  light,
  busy,
  follow,
  drift,
  chain,
  advice,
  settle,
  fits,
  around,
  spills,
} from "../engine/aim.js";
import { strokes } from "./photo.js";
import { wage } from "./common.js";
import { go } from "./main.js";
import { on as aloud, read, speaks, tell as words } from "./aloud.js";

// what advice() says: its icon and its words
const SAY = {
  start: ["target", "liveTitle"],
  dark: ["sun", "aimDark"],
  still: ["hand", "aimStill"],
  load: ["wait", "starting"],
  look: ["wait", "aimLook"],
  point: ["target", "aimPoint"],
  closer: ["zoomIn", "aimCloser"],
  sharp: ["zoomOut", "aimSharp"],
  cut: ["zoomOut", "aimCut"],
  tight: ["flip", "aimTight"],
  good: ["check", "aimGood"],
};
const WHY = {
  NotAllowedError: "liveBlocked",
  SecurityError: "liveBlocked",
  NotFoundError: "liveNone",
  OverconstrainedError: "liveNone",
  counter: "failed",
};
const SIZE = { width: { ideal: 1920 }, height: { ideal: 1920 } };
const ZOOM = [1, 2, 3];
// the most pixels a side that are counted, and that are kept as the photo
const COUNT = 1440;
const KEEP = 2200;
// the camera she switched to stays chosen while the app is open
let chosen = null;

// the speed it writes down when it has lost the cloth
const LOST = 1.2;
// nothing for her to do, so nothing to say
const SILENT = ["start", "load", "look"];
// the same hint is said again after this long
const AGAIN = 6000;

const clock = () => performance.now();
const square = (src, x, y, cut, side, into = document.createElement("canvas")) => {
  if (into.width !== side || into.height !== side) into.width = into.height = side;
  const c = into.getContext("2d", { willReadFrequently: true });
  c.imageSmoothingQuality = "medium";
  c.drawImage(src, x, y, cut, cut, 0, 0, side, side);
  return into;
};

// back: she is photographing the back of the cloth. speed: {perMin}, if it is known. take(canvas): her photo
export default function (view, { back = false, speed = null, take }) {
  const touch = matchMedia("(pointer: coarse)").matches;
  const video = h("video", { playsinline: true, muted: true, autoplay: true, "aria-label": t("liveBtn") });
  const lines = h("canvas", { class: "lines" });
  const lens = h("div", { class: "lens" }, video, lines);
  const figure = h("p", { class: "figure" });
  const tools = h("div", { class: "tools", hidden: true });
  const says = h("p", { class: "aim", role: "status" });
  const cover = h("div", { class: "busy" });
  const shutter = btn(t("takePhoto"), () => shoot(), { kind: "primary", ic: "camera", disabled: true });
  const GUIDE =
    '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M2 20V9a7 7 0 0 1 7-7h11M80 2h11a7 7 0 0 1 7 7v11M98 80v11a7 7 0 0 1-7 7H80M20 98H9a7 7 0 0 1-7-7V80"/></svg>';
  const box = h("div", { class: "photo live" }, lens, h("div", { class: "aimbox", html: GUIDE }), cover);
  view.append(
    h("div", { class: "pagehead" }, h("h1", {}, t(back ? "photoBack" : "liveBtn"))),
    h("div", { class: "aimwrap" }, says, box, h("div", { class: "aimfoot" }, figure, tools)),
    h(
      "div",
      { class: "actbar" },
      btn(t("back"), () => go("measure"), { ic: "left" }),
      shutter,
    ),
  );

  let gone = false;
  // ---- the camera ----
  let stream = null;
  let track = null;
  let opening = 0;
  let zoom = 0;
  // true: the camera itself zooms, which shows more of the thread. Otherwise the middle is cut out
  let lensZoom = false;
  let lamp = false;
  const can = () => track?.getCapabilities?.() || {};
  function stop() {
    opening++;
    for (const q of stream?.getTracks() || []) {
      q.onended = null;
      q.stop();
    }
    stream = track = null;
    video.srcObject = null;
    shutter.disabled = true;
    forget();
  }
  const hide = (word, again) => {
    cover.replaceChildren(
      h(
        "div",
        {},
        icon(again ? "warn" : "wait", again ? "" : "spin"),
        h("p", {}, t(word)),
        again && btn(t("tryAgain"), () => open()),
      ),
    );
    words(() => t(again ? word : "sayLive"), again);
  };
  // some phones play no video before a tap, for example while they save power
  const tapped = () =>
    new Promise((ok, no) =>
      cover.replaceChildren(
        btn(t("liveTap"), () => video.play().then(ok, no), { kind: "primary", ic: "video" }),
      ),
    );
  async function open() {
    stop();
    const mine = opening;
    cover.hidden = false;
    hide("liveStart");
    tools.hidden = true;
    tell("start");
    const which = chosen ? { deviceId: { exact: chosen } } : { facingMode: { ideal: "environment" } };
    try {
      const ask = (video) => navigator.mediaDevices.getUserMedia({ video, audio: false });
      const s = await ask({ ...SIZE, ...which }).catch((e) => {
        if (WHY[e.name] === "liveBlocked" || mine !== opening) throw e;
        // the camera she chose may be gone, and some cameras refuse a size
        chosen = null;
        return ask({ facingMode: "environment" });
      });
      if (gone || mine !== opening) return s.getTracks().forEach((q) => q.stop());
      stream = s;
      track = s.getVideoTracks()[0];
      track.onended = () => fail({ name: "ended" });
      video.srcObject = s;
      await video.play().catch(tapped);
      if (gone || mine !== opening) return;
      const facing = track.getSettings?.().facingMode;
      // a camera that looks at her shows a mirror, as she expects. The photo itself is never mirrored
      lens.classList.toggle("flip", facing ? facing === "user" : !touch);
      cover.hidden = true;
      await tune();
      if (gone || mine !== opening) return;
      await buttons();
      if (gone || mine !== opening) return;
      shutter.disabled = false;
      words(hint, false);
      tell(ready ? "look" : "load");
      look();
      load();
    } catch (e) {
      if (!gone && mine === opening) fail(e);
    }
  }
  function fail(e) {
    console.warn("the camera did not start:", e?.name || e);
    stop();
    cover.hidden = false;
    tools.hidden = true;
    tell("start");
    hide(WHY[e?.name] || "liveBusy", true);
  }
  // Zoom, lamp and focus go in one request: a camera forgets whatever the newest request does not name.
  async function tune() {
    const c = can();
    const set = {};
    lensZoom = c.zoom?.max >= 2;
    // no phone sees sharply from so near that one flower fills the picture, so a phone that can zoom does
    zoom ||= touch && lensZoom ? 2 : 1;
    if (lensZoom) set.zoom = Math.min(c.zoom.max, Math.max(c.zoom.min || 1, zoom));
    if (c.focusMode?.includes?.("continuous")) set.focusMode = "continuous";
    if (c.torch) set.torch = lamp;
    if (Object.keys(set).length)
      try {
        await track.applyConstraints({ advanced: [set] });
      } catch (e) {
        console.warn("the camera kept its settings:", e?.name || e);
        lensZoom = false;
      }
    video.style.transform = lensZoom || zoom === 1 ? "" : `scale(${zoom})`;
    forget();
  }
  async function buttons() {
    const cams = (await navigator.mediaDevices.enumerateDevices?.().catch(() => [])) || [];
    const ids = cams.filter((q) => q.kind === "videoinput" && q.deviceId).map((q) => q.deviceId);
    const tool = (word, inside, on, pressed) =>
      h(
        "button",
        { type: "button", "aria-label": t(word), title: t(word), "aria-pressed": pressed, onclick: on },
        inside,
      );
    const draw = () =>
      tools.replaceChildren(
        ...[
          tool("liveZoom", zoom + "×", async () => {
            zoom = ZOOM[(ZOOM.indexOf(zoom) + 1) % ZOOM.length];
            draw();
            await tune();
          }),
          can().torch &&
            tool(
              "liveLamp",
              icon("sun"),
              async () => {
                lamp = !lamp;
                draw();
                await tune();
              },
              String(lamp),
            ),
          ids.length > 1 &&
            tool("liveOther", icon("flip"), () => {
              const now = track?.getSettings?.().deviceId || chosen;
              chosen = ids[(ids.indexOf(now) + 1) % ids.length];
              lamp = false;
              open();
            }),
        ].filter(Boolean),
      );
    draw();
    tools.hidden = false;
  }

  // ---- following the cloth ----
  // follow() of the picture that was counted last
  let hold = null;
  // where the cloth is now, seen from that picture
  let place = SAME;
  // where that picture is, seen from the one the lines were drawn on. null: there are no lines
  let drawn = null;
  // how fast the camera moves, in parts of the picture a second
  let pace = LOST;
  let seen = 0;
  let answer = null;
  let counts = [];
  // the picture that was counted last, if it was good enough to keep
  let best = null;
  function forget() {
    hold = drawn = answer = best = null;
    place = SAME;
    counts = [];
    odd = false;
    agree = 0;
    pace = LOST;
    fresh = true;
    lines.style.opacity = 0;
    show(false);
  }
  const where = () => {
    const W = video.videoWidth;
    const H = video.videoHeight;
    const cut = Math.min(W, H) / (lensZoom ? 1 : zoom);
    return [(W - cut) / 2, (H - cut) / 2, cut];
  };
  const tiny = document.createElement("canvas");
  const small = (src, x, y, cut) =>
    grey(square(src, x, y, cut, N, tiny).getContext("2d").getImageData(0, 0, N, N).data);
  const plain = (g) => busy(g) < AIM.plain;
  function move(g, now) {
    const was = place;
    const T = hold?.(g);
    let speed = 0;
    if (T) {
      place = T;
      speed = (drift(T, was) * 1000) / Math.max(1, now - seen);
    } else {
      // a new piece of cloth, or a bare table
      const bare = plain(g);
      if (hold || !bare) {
        forget();
        speed = LOST;
      }
      hold = bare ? null : follow(g);
    }
    pace = Math.min(LOST, Math.max(speed, pace * 0.75));
    seen = now;
  }
  function look() {
    if (gone || !stream) return;
    requestAnimationFrame(look);
    const now = clock();
    if (now - seen < 45 || !video.videoWidth || document.hidden) return;
    const g = small(video, ...where());
    move(g, now);
    const dark = light(g) < AIM.dark;
    const moving = pace > AIM.fast;
    if (!asking && !dark && now > rest && (!moving || now - asked > 1600)) ask(now);
    const T = drawn && chain(drawn, place);
    lines.style.opacity = T ? 1 : 0;
    if (T) {
      const w = lens.clientWidth;
      lines.style.transform = `matrix(${T.a},${T.b},${-T.b},${T.a},${T.x * w},${T.y * w})`;
    }
    const k = advice({ dark, moving, got: answer, side: answer?.side });
    tell(k === "look" && !ready ? "load" : k);
    voice(now);
  }

  // ---- counting ----
  // the counter itself has to be on the phone first. Only the first visit waits for it
  let ready = false;
  let loading = null;
  const load = () =>
    (loading ||= warm().then(
      () => (ready = true),
      () => {
        loading = null;
        if (!gone) fail({ name: "counter" });
      },
    ));
  let asking = false;
  let asked = 0;
  let rest = 0;
  // how many answers in a row read the thread at the same width, and the looks since the last fresh start
  let agree = 0;
  let turn = 0;
  let odd = false;
  const pair = [document.createElement("canvas"), document.createElement("canvas")];
  function ask(now) {
    asking = true;
    asked = now;
    const [x, y, cut] = where();
    const side = Math.min(COUNT, Math.round(cut));
    const shot = square(
      video,
      x,
      y,
      cut,
      side,
      pair.find((c) => c !== best),
    );
    // the new lines will belong to this very picture, so from here on the cloth is followed from it
    const g = small(shot, 0, 0, side);
    if (drawn) drawn = chain(drawn, place);
    place = SAME;
    hold = plain(g) ? null : follow(g);
    const mine = hold;
    // Once two answers agree on how wide the thread is, one look at that zoom level is enough, and only at the
    // flower. Now and then it starts afresh, so that a wrong one can't stay
    const ok = ["ok", "check"];
    const sure = agree > 0 && !odd && ++turn % 8;
    // how wide the thread is in this picture. She may have moved nearer or away since the last one
    const thread = answer?.width
      ? (answer.width / answer.scale) * Math.hypot(drawn?.a ?? 1, drawn?.b ?? 0)
      : 0;
    const want = answer?.want;
    const from = sure && thread ? want / thread : 0;
    const area = sure && drawn ? around(answer.box, drawn, answer.side) : null;
    count(shot, { middle: back ? "all" : "one", from, want: from ? want : undefined, area })
      .then((got) => {
        if (gone || !stream || hold !== mine) return;
        // one answer that does not fit is not believed until the next one says the same
        const fit = !spills(got.box, area, side) && fits(got, answer, counts);
        if (!fit && !odd) return (odd = true);
        if (!fit) counts = [];
        odd = false;
        const same = ok.includes(got.flag) && Math.abs(got.width / got.scale / thread - 1) < 0.15;
        agree = same ? agree + 1 : 0;
        answer = { ...got, side };
        const good = advice({ got, side }) === "good";
        if (good) counts.push(got.count);
        best = good ? shot : null;
        show(good);
        const k = (lens.clientWidth * (devicePixelRatio || 1)) / side;
        lines.width = lines.height = Math.round(side * k);
        strokes(lines.getContext("2d"), ok.includes(got.flag) ? got.marks : [], k);
        drawn = SAME;
      })
      .catch((e) => {
        console.warn("this picture was not counted:", e?.message || e);
        rest = clock() + 3000;
      })
      .finally(() => {
        asking = false;
        // at least as long a rest as the count took, and longer once the number stands: a phone in the hand
        // must not get hot
        const took = clock() - now;
        const same = counts.slice(-3);
        const stands = same.length === 3 && Math.max(...same) - Math.min(...same) <= 0.04 * same[0] + 1;
        rest = Math.max(
          rest,
          clock() + Math.min(5000, Math.max(stands ? 1200 : 250, took * (stands ? 3 : 1))),
        );
      });
  }
  function show(yes) {
    if (!yes || !counts.length) return figure.replaceChildren(h("small", {}, t("liveSub")));
    const n = settle(counts);
    const p = speed && price(n, speed.perMin, wage());
    const [before, after] = t("liveN", { n: "#" }).split("#");
    figure.replaceChildren(
      h("span", {}, before, h("b", {}, String(n)), after),
      h(
        "small",
        {},
        t(answer.box ? "inFlower" : "inPhoto") + (p ? ". " + t("livePrice", { ask: rs(p.ask) }) : ""),
      ),
    );
  }
  // a new hint has to hold for a moment, or the words would flicker
  let told = "";
  let toldAt = 0;
  let next = "";
  let since = 0;
  function tell(k) {
    if (k === told) return (next = k);
    const now = clock();
    if (k !== next) {
      next = k;
      since = now;
    }
    // "good" goes as soon as the cloth it was about is gone
    const gone = told === "good" && !answer;
    if (told && !gone && now - since < (k === "good" ? 0 : 400)) return;
    told = k;
    toldAt = now;
    const [ic, word] = SAY[k];
    says.className = "aim" + (k === "good" ? " good" : "");
    box.classList.toggle("good", k === "good");
    // the number stands only as long as what she sees is good
    if (k !== "still") show(k === "good");
    says.replaceChildren(icon(ic, "l"), t(back && k === "tight" ? "tightTitle" : word));
  }
  // The hints aloud, if she wants every step read: one at a time, once it has stood for a moment, and again
  // only after a while. "Good" comes again only for another piece of cloth
  let said = "";
  let saidAt = 0;
  let fresh = true;
  const hint = () =>
    told === "good"
      ? t("sayGood", { n: settle(counts) })
      : t(SILENT.includes(told) ? "sayLive" : SAY[told][1]);
  async function voice(now) {
    if (!aloud() || speaks() || SILENT.includes(told) || now - toldAt < 600) return;
    if (told === said && (now - saidAt < AGAIN || (told === "good" && !fresh))) return;
    said = told;
    fresh = false;
    await read(hint());
    saidAt = clock();
  }
  function shoot() {
    if (!stream) return;
    // pressing the button shakes the phone. As long as the cloth is still in the same place, the steady
    // picture that was just counted is better than a smeared one
    const [x, y, cut] = where();
    const still = best && drawn && drift(chain(drawn, place), SAME) < 0.12;
    const photo = still ? best : square(video, x, y, cut, Math.min(KEEP, Math.round(cut)));
    navigator.vibrate?.(12);
    end();
    take(photo);
  }

  // the camera is off whenever she can't see this page
  const shown = () => {
    if (document.hidden) stop();
    else if (!stream && !gone) open();
  };
  function end() {
    gone = true;
    document.removeEventListener("visibilitychange", shown);
    stop();
  }
  document.addEventListener("visibilitychange", shown);
  load();
  view.addEventListener("shown", () => open(), { once: true });
  return end;
}
