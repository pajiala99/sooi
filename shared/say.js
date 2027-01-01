// Reads a sentence aloud. Uses the phone's own voices, so it works with no internet. If server.py was started
// with a Sarvam key, it asks that first for a more natural Indian voice and falls back to the phone when
// there is no answer.
let voices = [];
let cloud = null;
let sound = null;
let token = 0;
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
export function hush() {
  token++;
  globalThis.speechSynthesis?.cancel();
  if (sound) {
    sound.pause();
    sound = null;
  }
}

async function fromCloud(text, lang) {
  if (cloud === false || !navigator.onLine) return null;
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
// Resolves to "done", "none" (no voice for this language) or "stopped".
export async function say(text, lang) {
  hush();
  const mine = token;
  const b = await fromCloud(text, lang);
  if (mine !== token) return "stopped";
  if (b)
    return new Promise((yes) => {
      const u = URL.createObjectURL(b);
      sound = new Audio(u);
      const end = (w) => {
        URL.revokeObjectURL(u);
        yes(w);
      };
      sound.onended = () => end("done");
      sound.onpause = () => end("stopped");
      sound.onerror = () => end("none");
      sound.play().catch(() => end("none"));
    });
  const S = globalThis.speechSynthesis;
  const v = voice(lang);
  if (!S || (!v && voices.length)) return "none";
  return new Promise((yes) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = v?.lang || TAG[lang];
    if (v) u.voice = v;
    u.rate = 0.92;
    u.onend = () => yes(mine === token ? "done" : "stopped");
    u.onerror = (e) => yes(["canceled", "interrupted"].includes(e.error) ? "stopped" : "none");
    S.speak(u);
  });
}
