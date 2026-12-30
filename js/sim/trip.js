// Bir seferin kuralları: duraklar, kapılar, yolcular, tarife ve puan. Bütün durum değişmezdir.
import { initialMotion, stepMotion } from './physics.js';
import { limitFor } from './limits.js';
import { catCost, stepCat, isInWay } from './cat.js';
import { isTerminal } from './lines.js';
import { buildSignals, passSignals, stepSignals } from './signals.js';

export const DOOR_TIME = 2.2;
export const DOOR_WARNING = 1.8; // kapılar kapanmadan önceki uyarı sesi, saniye
export const STOP_TOLERANCE = 6;
const SLIP_NOTICE = 12; // kayma uyarısı en sık bu kadar saniyede bir
const CRASH_SPEED = 0.6; // m/s; bundan yavaş değme kaza sayılmaz
const CRASH_HOLD = 4; // saniye; kazadan sonra araç durduğu yerde bekler
const CRASH_COST = 20; // puan
const ELEVATION = { Hauptbahnhof: 129, 'Berliner Allee': 134, 'Rhein-/Neckarstraße': 139, Luisenplatz: 145, Kongresszentrum: 144, Schloss: 148,
  'Schulstraße': 154, 'Heinrichstraße': 160, 'Goethestraße': 162, 'Freiberger Platz': 159, Orangerie: 154, Knabenschule: 157, 'Ludwigshöhstraße': 166, Lichtenbergschule: 165,
  'TZ Rhein Main': 130, 'Maria-Goeppert-Straße': 131, Waldfriedhof: 120, 'Otto-Hesse-Straße': 115, 'Flughafenstraße': 107, 'Sankt Stephan': 105, 'Kantstraße': 102, Wagenhalle: 100, 'Hans-Karl-Platz/Am Markt': 100, 'Platz Bar-le-Duc': 97 }; // metre, Open-Meteo
const CRUISE = 6.4; // m/s, tarifenin ortalama hızı
const DWELL = 22;

// from: seferin başladığı durak
// isFree: Sonderfahrt; tarife yoktur, durak atlamak serbesttir
// hasCat: raydan kedi geçer; yalnız oyuncunun tramvayında açıktır (sim/cat.js)
export function buildTrip({ route, vehicle, limits, random = Math.random, surface = 'dry', from = 0, isFree = false, hasCat = false }) {
  const used = route.stops.slice(from);
  if (used.length < 2) throw new Error('Seferde en az iki durak olmalı');
  const targets = used.map((x) => ({ name: x.name, target: (x.b ?? x.s + 14) - 1.5, gap: x.gap ?? 0, start: x.a }));
  let clock = 25;
  const stops = targets.map((x, i) => {
    if (i > 0) clock += (x.target - targets[i - 1].target) / CRUISE + (i > 1 ? DWELL : 0);
    const isLast = i === targets.length - 1;
    const isFirst = i === 0;
    // Hauptbahnhof ve Frankenstein varış peronunda herkes iner; araç dönüş halkasından boş geçer.
    const isEmptied = isLast || (i > 0 && isTerminal(x.name) && targets[i + 1].name === x.name);
    return {
      ...x, due: Math.round(clock / 5) * 5, served: false, missed: false, error: null, departed: null, arrived: null,
      waiting: isEmptied ? 0 : Math.round(10 + random() * (isFirst ? 22 : 14)),
      leaving: 0, share: isFirst ? 0 : isEmptied || isTerminal(x.name) ? 1 : x.name === 'Schloss' ? 0.85 : 0.15 + random() * 0.25,
    };
  });
  return {
    vehicle, limits, surface, stops, isFree, hasCat, cat: null, catsMet: [], elevation: elevationProfile(route.stops),
    motion: initialMotion(targets[0].target),
    signals: buildSignals(route.crossings.filter(([a]) => a > targets[0].target + 5), targets.map((x) => x.target)),
    time: 0, next: 0, passengers: 0, doors: 0, doorsWanted: false, warning: 0, boardTimer: 0,
    over: false, events: [], stats: { overspeed: 0, harsh: 0, signals: 0, missed: 0, emergency: 0, crashes: 0, cats: 0, maxKmh: 0 }, harshCool: 0, slipCool: 0, crashHold: 0,
  };
}

const elevationProfile = (stops) => stops.filter((x) => x.name in ELEVATION).map((x) => [x.s, ELEVATION[x.name]]);

export function gradeAt(profile, s) {
  const i = profile.findIndex(([a], n) => n < profile.length - 1 && s >= a && s < profile[n + 1][0]);
  if (i < 0) return 0;
  const [[a, ha], [b, hb]] = [profile[i], profile[i + 1]];
  return (hb - ha) / (b - a);
}

export function toggleDoors(trip) {
  if (trip.over) return trip;
  if (trip.doorsWanted) {
    if (trip.stops[trip.next]?.leaving > 0) return withEvent(trip, 'busy');
    return { ...trip, doorsWanted: false, warning: DOOR_WARNING };
  }
  if (trip.motion.v > 0.05) return withEvent(trip, 'moving');
  const stop = trip.stops[trip.next];
  const error = stop ? trip.motion.s - stop.target : Infinity;
  if (!stop || Math.abs(error) > STOP_TOLERANCE) return withEvent(trip, 'offPlatform');
  if (stop.served) return { ...trip, doorsWanted: true };
  const leaving = Math.round(trip.passengers * stop.share);
  const stops = trip.stops.map((x, i) => (i === trip.next ? { ...x, served: true, error, leaving, arrived: x.arrived ?? trip.time } : x));
  return withEvent({ ...trip, doorsWanted: true, boardTimer: 0, stops }, 'arrived', { stop: stop.name, error });
}

const withEvent = (trip, type, data = {}) => ({ ...trip, events: [...trip.events, { type, ...data }] });

export function stepTrip(trip, { lever, emergency, isHeld = false }, path, dt, random = Math.random) {
  if (trip.over) return trip.events.length ? { ...trip, events: [] } : trip;
  const base = { ...trip, events: [], time: trip.time + dt };
  return [stepDoors, stepBoarding, wait, move, meetCat, checkSignals, checkStops, score]
    .reduce((t, f) => f(t, { lever, emergency: emergency || t.crashHold > 0, isHeld, path, dt, random }), base);
}

function stepDoors(t, { dt }) {
  if (!t.doorsWanted && t.warning > 0) return { ...t, warning: Math.max(0, t.warning - dt) };
  const doors = Math.max(0, Math.min(1, t.doors + (t.doorsWanted ? 1 : -1) * (dt / DOOR_TIME)));
  return doors === t.doors ? t : { ...t, doors };
}

function stepBoarding(t, { dt }) {
  const stop = t.stops[t.next];
  if (!stop || t.doors < 1 || !stop.served) return t;
  if (stop.leaving + stop.waiting === 0) {
    return t.next === t.stops.length - 1 ? withEvent({ ...t, over: true }, 'finished') : { ...t, boardTimer: t.boardTimer + dt };
  }
  const timer = t.boardTimer + dt;
  if (timer < t.vehicle.boarding * 0.6) return { ...t, boardTimer: timer };
  const out = stop.leaving > 0;
  const full = !out && t.passengers >= t.vehicle.seats + t.vehicle.standing;
  const patch = out ? { leaving: stop.leaving - 1 } : { waiting: full ? 0 : stop.waiting - 1 };
  const passengers = t.passengers + (out ? -1 : full ? 0 : 1);
  return { ...t, boardTimer: 0, passengers, stops: t.stops.map((x, i) => (i === t.next ? { ...x, ...patch } : x)) };
}

// Öndeki tramvay ya da raydaki kedi yüzünden geçen süre tarifeye eklenir
function wait(t, { isHeld, dt }) {
  return isHeld || isInWay(t.cat) ? { ...t, stops: t.stops.map((x) => (x.served ? x : { ...x, due: x.due + dt })) } : t;
}

// Çarpma: hız bir anda değişir, sertse zorunlu fren devreye girer. Çarpılan değil, çarpan puan kaybeder.
export function strikeTrip(trip, v, closing, isFault = true) {
  const struck = { ...trip, motion: { ...trip.motion, v } };
  if (closing < CRASH_SPEED) return struck;
  const isNew = trip.crashHold <= 0;
  const next = { ...struck, crashHold: CRASH_HOLD, stats: { ...trip.stats, crashes: trip.stats.crashes + (isNew && isFault ? 1 : 0) } };
  return isNew ? withEvent(next, 'crash', { speed: closing }) : next;
}

function move(t, { lever, emergency, path, dt }) {
  const env = { grade: gradeAt(t.elevation, t.motion.s - t.vehicle.length / 2), curvature: path.curvature(t.motion.s - 8), passengers: t.passengers, surface: t.surface };
  const locked = t.doors > 0 || t.doorsWanted;
  const motion = stepMotion(t.motion, { vehicle: t.vehicle, lever: locked ? Math.min(lever, -0.3) : lever, emergency, tractionLocked: locked }, env, dt);
  if (motion.s >= path.length - 2) return withEvent({ ...t, motion: { ...motion, v: 0, a: 0 }, over: true }, 'finished');
  const isNew = motion.isSlipping && t.slipCool <= 0;
  const crashHold = motion.v < 0.02 ? Math.max(0, t.crashHold - dt) : t.crashHold;
  const next = { ...t, motion, crashHold, slipCool: isNew ? SLIP_NOTICE : Math.max(0, t.slipCool - dt) };
  return isNew ? withEvent(next, 'slip') : next;
}

function meetCat(t, { dt }) {
  if (!t.hasCat) return t;
  const { type, ...met } = stepCat(t, dt);
  const next = { ...t, ...met };
  if (!type) return next;
  return withEvent(type === 'catScared' ? { ...next, stats: { ...t.stats, cats: t.stats.cats + 1 } } : next, type);
}

function checkSignals(t, { dt, random }) {
  const stop = t.stops[t.next];
  // Kaçırılmış durak sinyal talebini engellemez
  const canServe = stop && !stop.served && t.motion.s <= stop.target + STOP_TOLERANCE;
  const blockedUntil = stop && (canServe || t.doorsWanted) ? stop.target : null;
  const stepped = stepSignals(t.signals, { front: t.motion.s, length: t.vehicle.length, blockedUntil }, dt, random);
  const { signals, violated } = passSignals(stepped, t.motion.s);
  const next = { ...t, signals };
  if (!violated.length) return next;
  return withEvent({ ...next, stats: { ...t.stats, signals: t.stats.signals + violated.length } }, 'signal');
}

function checkStops(t) {
  const stop = t.stops[t.next];
  if (!stop || (stop.served && (t.doorsWanted || t.doors > 0))) return t;
  const limit = stop.served ? Math.max(3, stop.error + 3) : STOP_TOLERANCE + 20;
  if (t.motion.s < stop.target + limit) return t;
  const stops = t.stops.map((x, i) => (i === t.next ? { ...x, departed: t.time, missed: !x.served } : x));
  if (t.isFree) return { ...t, stops, next: t.next + 1 };
  const isLast = t.next === t.stops.length - 1;
  const advanced = { ...t, stops, next: isLast ? t.next : t.next + 1, over: isLast };
  const missed = stop.served ? advanced : withEvent({ ...advanced, stats: { ...t.stats, missed: t.stats.missed + 1 } }, 'missed', { stop: stop.name });
  return isLast ? withEvent(missed, 'finished') : missed;
}

function score(t, { emergency, dt }) {
  const kmh = t.motion.v * 3.6;
  const limit = limitFor(t.limits, t.motion.s, t.vehicle.length);
  const isHarsh = t.crashHold <= 0 && t.motion.v > 0.6 && t.motion.a < -1.75;
  const harshNow = isHarsh && t.harshCool <= 0;
  const stats = {
    ...t.stats,
    maxKmh: Math.max(t.stats.maxKmh, kmh),
    overspeed: t.stats.overspeed + (kmh > limit + 3 ? dt : 0),
    harsh: t.stats.harsh + (harshNow && !emergency ? 1 : 0),
    emergency: t.stats.emergency + (harshNow && emergency ? 1 : 0),
  };
  const next = { ...t, stats, limit, harshCool: isHarsh ? 3 : Math.max(0, t.harshCool - dt) };
  return harshNow ? withEvent(next, 'harsh') : next;
}

// 100 üzerinden puan: durak isabeti, dakiklik, hız, konfor, sinyal. Çarpışma ve ürkütülen kedi puan düşürür.
export function rateTrip(trip) {
  const served = trip.stops.slice(1).filter((x) => x.served);
  const total = trip.stops.length - 1;
  const mean = (list, f) => (list.length ? list.reduce((m, x) => m + f(x), 0) / list.length : 0);
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const parts = {
    precision: 25 * (served.length / total) * mean(served, (x) => clamp(1 - (Math.abs(x.error) - 0.5) / STOP_TOLERANCE)),
    punctual: 25 * (served.length / total) * mean(served, (x) => clamp(1 - (Math.abs(x.arrived - x.due) - 25) / 120)),
    speed: 20 * clamp(1 - trip.stats.overspeed / 25),
    comfort: 15 * clamp(1 - (trip.stats.harsh + trip.stats.emergency) / 5),
    signals: 15 * clamp(1 - trip.stats.signals / 2),
  };
  const penalties = { crashes: CRASH_COST * trip.stats.crashes, cats: catCost(trip.stats.cats) };
  const penalty = penalties.crashes + penalties.cats;
  const sum = Math.max(0, Object.values(parts).reduce((a, b) => a + b, 0) - penalty);
  return { total: Math.round(sum), stars: sum >= 90 ? 5 : sum >= 75 ? 4 : sum >= 58 ? 3 : sum >= 38 ? 2 : 1, parts, penalty, penalties };
}
