// Pure deal logic. All prices, offers and forecasts are invented.
export const START = 8;
export const END = 31;
export const LIST = 54990;
export const MAX_OFF = 2500;
export const WALLET = 60000;

const JAN = [54990, 54990, 54490, 54990, 54990, 54490, 53990, 53990, 53490, 53490, 52990, 52490, 51990, 50990, 49990, 48990, 47990, 47990, 48490, 49490, 50990, 51990, 52490, 51490, 50490, 49990, 52990, 54490, 54990, 54990, 54990];
// The same month when the forecast turns out wrong.
const LATE = JAN.map((p, i) => (i + 1 < 13 ? p : Math.max(p, i + 1 < 24 ? 52490 : 49990)));

export const OFFERS = [
  { id: 'icici', name: 'ICICI card', off: 2000 },
  { id: 'coupon', name: 'New Year coupon', off: 500 },
  { id: 'gift', name: 'Gift card', off: 900 },
  { id: 'sbi', name: 'SBI card', off: 1500 },
];

export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

export function priceAt(day, late = false) {
  const m = late ? LATE : JAN;
  const d = clamp(day, 1, 31);
  const i = Math.floor(d);
  const a = m[i - 1];
  const b = m[Math.min(i, 30)];
  return a + (b - a) * (d - i);
}

export function bestDay(from = START, late = false) {
  let best = from;
  for (let d = from; d <= END; d++) if (priceAt(d, late) < priceAt(best, late)) best = d;
  return best;
}

// 1 = the coin faces you, 0 = it is edge-on.
export function timeFacing(day, late = false) {
  const low = priceAt(bestDay(START, late), late);
  return clamp((LIST - priceAt(day, late)) / (LIST - low), 0, 1);
}

export const totalOff = (on) => OFFERS.reduce((a, o) => a + (on.has(o.id) ? o.off : 0), 0);
export const payFacing = (on) => clamp(totalOff(on) / MAX_OFF, 0, 1);

export function toggleOffer(on, id) {
  const next = new Set(on);
  const offer = OFFERS.find((o) => o.id === id);
  if (next.has(id)) {
    next.delete(id);
    return { ok: true, on: next, removed: id, msg: `${offer.name} taken off` };
  }
  if (id === 'sbi') return { ok: false, on: next, msg: 'SBI only works if you pay in instalments' };
  if (id === 'gift' && next.has('icici')) return { ok: false, on: next, msg: 'Can’t join ICICI, which saves ₹1,100 more' };
  if (id === 'icici' && next.has('gift')) {
    next.delete('gift');
    next.add(id);
    return { ok: true, on: next, removed: 'gift', msg: 'ICICI knocks out the gift card and saves ₹1,100 more' };
  }
  next.add(id);
  return { ok: true, on: next, msg: `${inr(offer.off)} off with your ${offer.id === 'gift' ? 'gift card' : offer.name}` };
}

// What stays in the wallet if the agent buys on this day with these offers.
export const leftAfter = (day, on = new Set(), late = false) => WALLET - priceAt(day, late) + totalOff(on);
