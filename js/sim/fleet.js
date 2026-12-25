// Hattaki bütün tramvayların birbirine göre yeri. Tramvay: { key, path, trip }; listede önde olan öncelikli gider.
import { isNoseToNose, isOnWayOf, roomFor } from './ahead.js';
import { opposing, blockRoom, isInside } from './blocks.js';

const CLEARANCE = 26; // metre; hatta giren tramvayın çevresinde kimse olmamalı
const known = new WeakMap();

export function sectionsOf(a, b) {
  if (a.key === b.key) return [];
  if (!known.has(a.path)) known.set(a.path, new WeakMap());
  if (!known.has(b.path)) known.set(b.path, new WeakMap());
  const mine = known.get(a.path);
  if (!mine.has(b.path)) {
    const found = opposing(a.path, b.path);
    mine.set(b.path, found);
    known.get(b.path).set(a.path, found.map((x) => ({ a: x.b, b: x.a }))); // iki tramvay aynı kesimleri görür
  }
  return mine.get(b.path);
}

// Bir tramvayın önündeki boş yer; isYielding: ötekinin geçeceği rayı boş bırakır
// Tek ray kesimine girmiş tramvay yol vermeden çıkar; yoksa kesimin başında bekleyenle birbirini kilitler.
export function roomTo(me, other, isYielding) {
  const sections = sectionsOf(me, other);
  const mustClear = sections.some(({ a, b }) => isInside(me.trip, a) && !isInside(other.trip, b));
  const isBlocked = !isYielding && isOnWayOf(other, me); // önceliği olan da, yolunda kalmış tramvayın çıkmasını bekler
  return Math.min(roomFor(me, other, (isYielding || isBlocked) && !mustClear), blockRoom(me.trip, other.trip, sections, isYielding));
}
export const roomOf = (me, list) => {
  const rank = list.indexOf(me);
  return list.reduce((room, other, i) => (other === me ? room : Math.min(room, roomTo(me, other, i < rank))), Infinity);
};

export const areLocked = (a, b) => isNoseToNose(roomFor(a, b, false), roomFor(b, a, false));

const gapTo = (p, { path, trip }) => {
  const n = Math.ceil(trip.vehicle.length / 8);
  return Math.min(...Array.from({ length: n + 1 }, (_, i) => { const q = path.at(trip.motion.s - (trip.vehicle.length * i) / n); return Math.hypot(q.x - p.x, q.z - p.z); }));
};

// Tramvay bu yere konabilir mi
export function isFree({ path, trip }, others) {
  const n = Math.ceil(trip.vehicle.length / 8);
  const body = Array.from({ length: n + 1 }, (_, i) => path.at(trip.motion.s - (trip.vehicle.length * i) / n));
  return others.every((o) => body.every((p) => gapTo(p, o) > CLEARANCE));
}
