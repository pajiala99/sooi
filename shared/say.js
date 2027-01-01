// Reads a sentence aloud. Uses the phone's own voices, so it works with no internet. If server.py was started
// with a Sarvam key, it asks that first for a more natural Indian voice and falls back to the phone when
// there is no answer.
let voices = [];
// null: not asked yet. false: this server has no voice of its own
let cloud = null;
let sound = null;
let token = 0;
// what is being spoken. Some browsers forget a sentence that nobody holds, and never say that it ended
let queue = [];
// tells whoever asked for it how it ended. Not every browser does that when it is cut off
let done = null;
const load = () => {
  voices = globalThis.speechSynthesis?.getVoices() || [];
};
if (globalThis.speechSynthesis) {
  load();
  speechSynthesis.addEventListener?.("voiceschanged", load);
}
const TAG = { en: "en-IN", hi: "hi-IN" };
function voice(lang) {
  const w = TAG[lang].toLowerCase();
  const c = (v) => v.lang.replace("_", "-").toLowerCase();
  return (
    voices.find((v) => c(v) === w && v.localService) ||
    voices.find((v) => c(v) === w) ||
    voices.find((v) => c(v).startsWith(lang)) ||
    null
  );
}
export const hasVoice = (lang) =>
  cloud === true || !!voice(lang) || (!voices.length && !!globalThis.speechSynthesis);
// Gives back whether something was cut off
export function hush() {
  token++;
  const S = globalThis.speechSynthesis;
  const cut = !!(S?.speaking || S?.pending);
  if (cut) S.cancel();
  if (sound) {
    sound.pause();
    sound = null;
  }
  done?.("stopped");
  done = null;
  return cut;
}

// server.py leaves this mark when it has a key. Everywhere else the phone speaks at once, without asking first
const cloudy = () =>
  cloud !== false && navigator.onLine && /(^|; )sooi-voice=1/.test(globalThis.document?.cookie || "");
async function fromCloud(text, lang) {
  try {
    const r = await fetch(new URL("../api/say", import.meta.url), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang }),
      signal: AbortSignal.timeout(6000),
    });
    if ([404, 405, 501].includes(r.status)) {
      cloud = false;
      return null;
    }
    if (!r.ok) return null;
    cloud = true;
    return await r.blob();
  } catch {
    return null;
  }
}
// An iPhone lets a page speak only after it has spoken once inside a tap. An empty sentence is enough for that
export const wake = () => globalThis.speechSynthesis?.speak(new SpeechSynthesisUtterance(""));

// Resolves to "done", "none" (no voice for this language, or the browser did not let it speak) or "stopped".
// begun: called when the first word can be heard
export async function say(text, lang, begun) {
  const cut = hush();
  const mine = token;
  if (!text) return "done";
  // nothing may be waited for on the way to the phone's own voice: an iPhone speaks the first time only if it
  // is asked inside the tap
  const b = cloudy() ? await fromCloud(text, lang) : null;
  // and some phones drop what is said in the same moment as something else is cut off
  if (cut) await new Promise((r) => setTimeout(r, 80));
  if (mine !== token) return "stopped";
  if (b)
    return new Promise((yes) => {
      const u = URL.createObjectURL(b);
      sound = new Audio(u);
      const end = (w) => {
        URL.revokeObjectURL(u);
        yes(w);
      };
      sound.onplaying = () => begun?.();
      sound.onended = () => end("done");
      sound.onpause = () => end("stopped");
      sound.onerror = () => end("none");
      sound.play().catch(() => end("none"));
    });
  const S = globalThis.speechSynthesis;
  const v = voice(lang);
  if (!S || (!v && voices.length)) return "none";
  return new Promise((yes) => {
    // a browser that does not allow it may say nothing at all
    const late = setTimeout(() => end("none"), 4000);
    const end = (how) => {
      clearTimeout(late);
      yes(how);
    };
    done = end;
    // sentence by sentence, because Chrome's online voices stop after about 15 seconds
    queue = sentences(text).map((s) => {
      const u = new SpeechSynthesisUtterance(s);
      u.lang = v?.lang || TAG[lang];
      if (v) u.voice = v;
      u.rate = 0.92;
      u.onstart = () => {
        clearTimeout(late);
        begun?.();
      };
      u.onerror = (e) => end(["canceled", "interrupted"].includes(e.error) ? "stopped" : "none");
      return u;
    });
    queue.at(-1).onend = () => end(mine === token ? "done" : "stopped");
    for (const u of queue) S.speak(u);
  });
}
export const sentences = (text) =>
  text
    .replace(/([.।?!])\s+/g, "$1\n")
    .split("\n")
    .filter((s) => s.trim());
