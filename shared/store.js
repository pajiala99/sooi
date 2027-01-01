// Everything is kept on this phone, in the browser's own database. Nothing here talks to a server.
// The tests open the app with ?db=-test, which is a separate database, so they can never touch real records.
const NAME =
  "sooi" + (new URLSearchParams(globalThis.location?.search || "").get("db") || "").replace(/[^\w-]/g, "");
const STORES = ["flowers", "photos", "speeds", "orders", "tests"];
let db = null;
const wait = (r) =>
  new Promise((yes, no) => {
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(r.error);
  });
async function open() {
  if (db) return db;
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () =>
    STORES.forEach(
      (s) => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s, { keyPath: "id" }),
    );
  db = await wait(r);
  db.onversionchange = () => {
    db.close();
    db = null;
  };
  return db;
}
const at = async (s, how = "readonly") => (await open()).transaction(s, how).objectStore(s);
// Photos are kept as plain bytes, because Safari refuses to store a Blob in a private window.
const pack = async (v) =>
  v.blob ? { ...v, blob: null, bytes: await v.blob.arrayBuffer(), type: v.blob.type } : v;
const unpack = (v) => (v?.bytes ? { ...v, bytes: null, blob: new Blob([v.bytes], { type: v.type }) } : v);
export const get = async (s, id) => unpack(await wait((await at(s)).get(id)));
export const all = async (s) =>
  (await wait((await at(s)).getAll())).map(unpack).sort((a, b) => (b.at || "").localeCompare(a.at || ""));
// Safari may clear a site that was not opened for a week, so the first save asks the browser to keep this one
let asked = false;
export const put = async (s, v) => {
  if (!asked) {
    asked = true;
    navigator.storage?.persist?.().catch(() => {});
  }
  const p = await pack(v);
  await wait((await at(s, "readwrite")).put(p));
  return v;
};
export const del = async (s, id) => wait((await at(s, "readwrite")).delete(id));
export const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export async function wipe() {
  for (const s of STORES) await wait((await at(s, "readwrite")).clear());
  localStorage.removeItem(NAME);
}

// Small settings live in localStorage so the first screen can use them at once.
const FIRST = {
  lang: "en",
  name: "",
  place: "",
  wageDay: null,
  consent: false,
  teach: false,
  aloud: false,
  seenGuide: false,
};
export function settings(change) {
  let s = { ...FIRST };
  try {
    s = { ...s, ...JSON.parse(localStorage.getItem(NAME) || "{}") };
  } catch {
    /* a damaged entry falls back to the defaults */
  }
  if (change) {
    s = { ...s, ...change };
    localStorage.setItem(NAME, JSON.stringify(s));
  }
  return s;
}
