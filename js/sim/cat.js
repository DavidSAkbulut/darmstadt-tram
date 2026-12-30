// Raydaki kedi: Katharinenstraße'ye yaklaşırken tramvayın önünden geçer. Sürücü yavaşlarsa kedi rahatça karşıya gider;
// yavaşlamazsa kedi son anda kaçar ve sefer puan kaybeder. Kediye hiçbir zaman çarpılmaz. Bütün durum değişmezdir.
import { limitFor } from './limits.js';
import { GRIP } from './physics.js';

const STOP = 'Katharinenstraße';
const BEFORE = 50; // metre; geçtiği yer perondan bu kadar öncedir
const LEAST_LIMIT = 30; // km/sa; tramvayın zaten yavaş gittiği virajda kedi çıkmaz
const NEAREST = 45; // metre; daha yakındaki tramvayın önüne çıkmaz
const REACTION = 3; // saniye; sürücünün görüp frene geçmesi için
const START = -4.6; // raya dik konum, metre; sağ taraf artıdır
const END = 3.4;
const CLEAR = 1.7; // metre; ray ortasından bu kadar uzaktaki kedi güvendedir
const PACE = Object.freeze({ walk: 0.95, wait: 0, cross: 2.1, run: 6, rest: 0 }); // m/s
const LAST_MOMENT = 1.15; // saniye; hızlı gelen tramvay bu kadar kala kedi kaçar
const ROOM = 4; // metre
const PASSED = 60; // metre; tramvay bu kadar uzaklaşınca kedi kaybolur
const COST = 10; // puan
export const YIELD_SPEED = 20 / 3.6; // m/s; bu hıza inen sürücü yol vermiş sayılır
export const YIELD_AT = 16; // metre; otomatik sürüş kediye bu kadar kala yavaşlamış olur

export const catCost = (count) => COST * count;
// Kedi, yol verilene kadar tramvayın önündedir
export const isInWay = (cat) => Boolean(cat) && !cat.isSettled;

const brakeOf = ({ vehicle, surface }) => Math.min(1, vehicle.brake * 0.6, (GRIP[surface] ?? GRIP.dry).brake * 0.6);
const warningAt = (trip) => {
  const { v } = trip.motion;
  return Math.max(NEAREST + 10, v * REACTION + Math.max(0, v * v - YIELD_SPEED ** 2) / (2 * brakeOf(trip)) + YIELD_AT);
};

// Önümüzdeki geçiş: { s, stop }; kedi her durakta seferde bir kez çıkar
function crossingAhead(trip) {
  const { s } = trip.motion;
  const stop = trip.stops.find((x) => x.name === STOP && x.start !== undefined && x.target > s && !trip.catsMet.includes(x.target));
  if (!stop) return null;
  const at = stop.start - BEFORE;
  return limitFor(trip.limits, at, 0) < LEAST_LIMIT ? null : { s: at, stop: stop.target };
}

function appear(trip) {
  const next = crossingAhead(trip);
  const left = next ? next.s - trip.motion.s : Infinity;
  if (left > warningAt(trip) || left < NEAREST) return {};
  return { cat: { s: next.s, x: START, phase: 'walk', isSettled: false }, catsMet: [...trip.catsMet, next.stop], type: 'catAhead' };
}

// Raydan en kısa yoldan çıkar
const flee = (cat) => ({ ...cat, phase: 'run', heading: cat.x < -CLEAR ? -1 : 1, isSettled: true });

function decide(cat, { s, v }) {
  const isOff = cat.x >= CLEAR || cat.x <= START;
  if (cat.phase === 'rest' || isOff) return { cat };
  const isTooLate = cat.s - s < v * LAST_MOMENT + ROOM;
  if (isTooLate && cat.phase !== 'run' && v > 0.3) return { cat: flee(cat), type: cat.isSettled || v <= YIELD_SPEED ? undefined : 'catScared' };
  if (cat.isSettled) return { cat };
  if (v <= YIELD_SPEED) return { cat: { ...cat, phase: 'cross', isSettled: true }, type: 'catSafe' };
  return { cat: cat.x >= 0 ? { ...cat, phase: 'wait' } : cat };
}

function walkOn(cat, dt) {
  const heading = cat.heading ?? 1;
  const x = Math.max(START, Math.min(END, cat.x + heading * PACE[cat.phase] * dt));
  const isThere = x >= END || (heading < 0 && x <= START);
  return { ...cat, x, phase: isThere ? 'rest' : cat.phase };
}

// Bir adım: { cat, catsMet?, type? }; type: catAhead, catSafe ya da catScared olayı
export function stepCat(trip, dt) {
  if (!trip.cat) return appear(trip);
  if (trip.motion.s > trip.cat.s + PASSED) return { cat: null };
  const { cat, type } = decide(trip.cat, trip.motion);
  return { cat: walkOn(cat, dt), ...(type && { type }) };
}
