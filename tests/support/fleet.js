import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Path } from '../../js/sim/path.js';
import { buildLimits } from '../../js/sim/limits.js';
import { zonesFor } from '../../js/sim/route.js';
import { buildTrip, stepTrip, toggleDoors } from '../../js/sim/trip.js';
import { autopilot } from '../../js/sim/autopilot.js';
import { VEHICLES } from '../../js/sim/vehicles.js';
import { bodyPoints, roomAhead } from '../../js/sim/ahead.js';
import { isFree, roomOf } from '../../js/sim/fleet.js';
import { ENTRY_GAP, botKeys, enter, firstStop, isThrough, returnKey, routeKey, throughRoute } from '../../js/sim/lines.js';

export const map = JSON.parse(readFileSync(new URL(process.env.TRAM_MAP ?? '../../data/map.json', import.meta.url)));
export const paths = Object.fromEntries(Object.entries(map.routes).map(([k, r]) => [k, new Path(r.pts)]));
const half = () => 0.5;

export function runner(key, vehicle, from = 0, surface = 'dry') {
  const path = paths[key];
  const route = isThrough(key) ? throughRoute(map.routes[key], path.length, VEHICLES[vehicle].length) : map.routes[key];
  const trip = buildTrip({ route, vehicle: VEHICLES[vehicle], limits: buildLimits(path, zonesFor(route)), random: half, from, surface });
  return { key, path, route, vehicle, surface, laps: 0, away: 0, still: 0, trip: isThrough(key) ? enter(trip) : trip };
}

const again = (r) => {
  const next = runner(returnKey(r.key), r.vehicle, 0, r.surface);
  return isThrough(r.key) ? { ...next, laps: r.laps + 1, away: 30 } : { ...next, laps: r.laps + 1, trip: { ...toggleDoors(next.trip), doors: 1 } };
};

export function drive(r, room) {
  const pilot = autopilot(r.trip, room);
  let trip = pilot.toggle ? toggleDoors(r.trip) : r.trip;
  for (let k = 0; k < 6; k++) trip = stepTrip(trip, pilot, r.path, 1 / 60, half);
  const isWaiting = trip.motion.v < 0.05 && trip.doors === 0 && room < 14;
  return trip.over ? again(r) : { ...r, trip, still: isWaiting ? r.still + 0.1 : 0 };
}

const touching = (a, b) => roomAhead(a.path, a.trip.motion.s, bodyPoints(b.path, b.trip));

const LIMIT = 90 * 60; // saniye; en uzun tur bundan kısa sürer
const FLEET = ['ST14', 'ST13', 'ST12'];

// Oyundaki gibi: oyuncu ve her hattan bir bot. Oyuncunun seferi bitene kadar kimse kimseye değmez, kimse kilitlenmez.
export function fleetTest(line, direction, surface) {
  const key = routeKey({ line, direction });
  test(`${key}: on hattın tramvayları değmeden ve kilitlenmeden gider`, () => {
    const me = runner(key, 'ST15', 0, surface);
    let entries = 0;
    let list = [{ ...me, trip: toggleDoors(me.trip) }, ...botKeys(line).map((k, i) => {
      const vehicle = FLEET[i % FLEET.length];
      return isThrough(k) ? { ...runner(k, vehicle, 0, surface), away: 2 + entries++ * ENTRY_GAP } : runner(k, vehicle, firstStop(k, map.routes[k], { line, direction }), surface);
    })];
    let [least, still, i] = [{ d: Infinity }, { t: 0 }, 0];
    for (; i < 10 * LIMIT && list[0].laps === 0; i++) {
      const live = list.filter((r) => r.away <= 0);
      list = list.map((r) => (r.away > 0 ? { ...r, away: r.away > 0.1 ? r.away - 0.1 : isFree(r, live) ? 0 : 1 } : drive(r, roomOf(r, live))));
      if (i % 5 || list[0].laps > 0) continue; // sefer bitti: oyuncu başa alınmıştır, yeri artık ölçülmez
      const now = list.filter((r) => r.away <= 0);
      now.forEach((a) => now.forEach((b) => { if (a !== b) { const d = touching(a, b); if (d < least.d) least = { d, a: a.key, b: b.key, s: Math.round(a.trip.motion.s), at: Math.round(i / 10) }; } }));
      now.forEach((r) => { if (r.still > still.t) still = { t: r.still, key: r.key, s: Math.round(r.trip.motion.s), at: Math.round(i / 10), all: now.map((o) => [o.key, Math.round(o.trip.motion.s)]) }; });
    }
    assert.ok(list[0].laps > 0, `bitmedi ${JSON.stringify([list.map((r) => [r.key, Math.round(r.trip.motion.s), r.laps]), still])}`);
    assert.ok(least.d > 1.5, JSON.stringify(least));
    assert.ok(still.t < 150, JSON.stringify(still));
  });
}
