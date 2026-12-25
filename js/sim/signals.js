// Kavşaklardaki tramvay sinyalleri (BOStrab): F0 = dur (yatay çizgi), F1 = geç (dikey çizgi).
const REQUEST_AT = 170;
const BEFORE = 7;
const PAST_MARK = 3.5; // metre; sinyal durak işaretinin üstüne gelmez, yoksa tramvay ikisinin arasında bekler kalır

// marks: durak işaretleri
function placeSignal(a, marks) {
  const s = a - BEFORE;
  const mark = marks.find((m) => m > s - PAST_MARK && m < a - 1);
  return mark === undefined ? s : Math.min(mark + PAST_MARK, a - 1);
}
export const buildSignals = (crossings, marks = []) => crossings.map(([a, b], id) => ({
  id, s: placeSignal(a, marks), clear: b + 3, aspect: 'F0', wait: null, passed: false,
}));

// Tramvay yaklaşınca yeşil talep eder; arada bekleyen durak varsa talep ertelenir.
export function stepSignals(signals, { front, length, blockedUntil }, dt, random) {
  return signals.map((g) => {
    if (front - length > g.clear) return g.aspect === 'F0' ? g : { ...g, aspect: 'F0' };
    if (g.passed) return g;
    const near = g.s - front < REQUEST_AT && !(blockedUntil !== null && blockedUntil < g.s);
    if (!near || g.aspect === 'F1') return g;
    const wait = g.wait === null ? 3 + random() * 11 : g.wait - dt;
    return wait <= 0 ? { ...g, wait: 0, aspect: 'F1' } : { ...g, wait };
  });
}

export function passSignals(signals, front) {
  const violated = signals.filter((g) => !g.passed && front > g.s + 1 && g.aspect === 'F0');
  const next = signals.map((g) => (!g.passed && front > g.s + 1 ? { ...g, passed: true } : g));
  return { signals: next, violated };
}

export const nextSignal = (signals, front) => signals.find((g) => !g.passed && g.s + 1 >= front) ?? null;
