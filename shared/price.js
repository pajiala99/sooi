// The sums behind the price. Every figure has a source in the deck's notes (SOURCES_AND_JURY_ANSWERS.md).
export const WAGE = { place: "Punjab", day: 518.69, hour: 64.83, hours: 8, from: "2026-05-01" };   // lowest legal wage, unskilled work: Rs 13,486 a month over 26 days
export const EXTRA = 1.2;   // Ethical Trading Initiative, Setting fair piece rates for homeworkers (2013): minimum wage / output x 120 / 100
export const DAY = 480;     // minutes in an 8-hour day

const cents = (v) => Math.round((v + Number.EPSILON) * 100) / 100;
export function price(count, perMin, wage = WAGE) {
  if (!(count > 0) || !(perMin > 0)) return null;
  const minutes = count / perMin, base = (minutes / 60) * wage.hour, full = base * EXTRA;
  return { minutes, base: cents(base), full: cents(full), ask: Math.ceil(cents(full) - 1e-9) };   // rounded up, never down
}
export const paysADay = (offer, minutes) => (offer >= 0 && minutes > 0 ? Math.round((offer / minutes) * DAY) : null);   // what an offer comes to over an 8-hour day
export const fair = (pay, wage = WAGE) => pay >= Math.floor(wage.day);   // 518.69 is shown as 519, so 518 and a bit still counts as paid
export function pieces(n, count, perMin, wage) {   // a whole cloth: flowers x the price of one before rounding, so that anyone can check it by multiplying
  const p = price(count, perMin, wage), all = price(count * n, perMin, wage); return p && all && { ...all, one: p.full, ask: Math.ceil(cents(p.full * n) - 1e-9) };
}

export const rs = (v, d = 0) => "₹" + Number(v).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });
export function clock(min, lang = "en") {   // 9.8 -> "9 min 48 s", 392 -> "6 h 32 min"
  const hi = lang === "hi", s = Math.round(min * 60); if (s < 3600) { const m = Math.floor(s / 60), r = s % 60; return hi ? `${m} मिनट${r ? ` ${r} सेकंड` : ""}` : `${m} min${r ? ` ${r} s` : ""}`; }
  const t = Math.round(min), h = Math.floor(t / 60), m = t % 60; return hi ? `${h} घंटे${m ? ` ${m} मिनट` : ""}` : `${h} h${m ? ` ${m} min` : ""}`;
}
export const one = (v) => (Math.round(v * 10) / 10).toLocaleString("en-IN", { maximumFractionDigits: 1 });
