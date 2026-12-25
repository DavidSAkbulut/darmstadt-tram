import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Path } from '../js/sim/path.js';
import { buildLimits } from '../js/sim/limits.js';
import { zonesFor } from '../js/sim/route.js';
import { buildTrip, stepTrip, toggleDoors } from '../js/sim/trip.js';
import { autopilot } from '../js/sim/autopilot.js';
import { VEHICLES } from '../js/sim/vehicles.js';
import { bodyPoints, roomAhead } from '../js/sim/ahead.js';
import { opposing } from '../js/sim/blocks.js';
import { isFree, roomOf } from '../js/sim/fleet.js';
import { enter, farStop, isThrough, routeKey, signOf, terminalOf, throughRoute, turnsOf } from '../js/sim/lines.js';

const map = JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url)));
const paths = Object.fromEntries(Object.entries(map.routes).map(([k, r]) => [k, new Path(r.pts)]));
const half = () => 0.5;

function runner(key, vehicle, from = 0, surface = 'dry') {
  const path = paths[key];
  const route = isThrough(key) ? throughRoute(map.routes[key], path.length, VEHICLES[vehicle].length) : map.routes[key];
  const trip = buildTrip({ route, vehicle: VEHICLES[vehicle], limits: buildLimits(path, zonesFor(route)), random: half, from, surface });
  return { key, path, route, vehicle, surface, laps: 0, away: 0, still: 0, trip: isThrough(key) ? enter(trip) : trip };
}

const again = (r) => {
  const next = runner(r.key, r.vehicle, 0, r.surface);
  return isThrough(r.key) ? { ...next, laps: r.laps + 1, away: 30 } : { ...next, laps: r.laps + 1, trip: { ...toggleDoors(next.trip), doors: 1 } };
};

function drive(r, room) {
  const pilot = autopilot(r.trip, room);
  let trip = pilot.toggle ? toggleDoors(r.trip) : r.trip;
  for (let k = 0; k < 6; k++) trip = stepTrip(trip, pilot, r.path, 1 / 60, half);
  const isWaiting = trip.motion.v < 0.05 && trip.doors === 0 && room < 14;
  return trip.over ? again(r) : { ...r, trip, still: isWaiting ? r.still + 0.1 : 0 };
}

const touching = (a, b) => roomAhead(a.path, a.trip.motion.s, bodyPoints(b.path, b.trip));

test('Karşılıklı tek ray kesimleri iki hatta da aynı yeri gösterir', () => {
  assert.equal(opposing(paths.round, paths['8']).length, 0);
  const found = opposing(paths.round, paths['3round']);
  assert.ok(found.length >= 2, JSON.stringify(found));
  for (const { a, b } of found) {
    const [p, q] = [paths.round.at((a[0] + a[1]) / 2), paths['3round'].at((b[0] + b[1]) / 2)];
    assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 60, JSON.stringify({ a, b }));
  }
});

test('Tabela hattın iki ucu arasında değişir', () => {
  assert.equal(terminalOf('8', 8), 'Arheilgen');
  assert.equal(signOf(900, turnsOf(paths['8'], map.routes['8']), '8', 8), 'Arheilgen');
  assert.equal(terminalOf('8back', 8), 'Alsbach');
  for (const [key, home] of [['1round', 'Hauptbahnhof'], ['7round', 'Schloss']]) {
    const route = map.routes[key];
    const turns = turnsOf(paths[key], route);
    const [arrive, leave] = route.stops.filter((x) => x.name === 'Frankenstein').map((x) => x.s);
    assert.equal(turns.length, 2, key);
    assert.ok(turns[0] > arrive - 60 && turns[0] < leave, `${key}: tabela depo halkasında değişir ${turns[0]} ${arrive} ${leave}`);
    const sign = (s) => signOf(s, turns, key, route.line);
    assert.equal(sign(1000), 'Frankenstein');
    assert.equal(sign(leave), home);
    assert.equal(sign(route.stops.findLast((x) => x.name === 'Eschollbrücker Straße').s), home);
    assert.equal(sign(paths[key].length - 1), 'Frankenstein');
    assert.equal(route.stops[farStop(route)].s, leave);
  }
  for (const key of ['round', '3lap', '3round']) {
    const route = map.routes[key];
    const turns = turnsOf(paths[key], route);
    const stop = (name) => route.stops.filter((x) => x.name === name).map((x) => x.s);
    const [schloss] = stop('Schloss');
    const [arrive, leave] = stop('Luisenplatz');
    assert.equal(turns.length, 2, key);
    assert.ok(turns[0] > arrive && turns[0] < schloss, `${key}: Schloss halkası Luisenplatz ile Schloss arasında başlar`);
    assert.ok(turns[1] > stop('Kirschenallee').concat(stop('Berliner Allee')).at(-1), `${key}: Hauptbahnhof halkası son ara duraktan sonra başlar`);
    const sign = (s) => signOf(s, turns, key, route.line);
    assert.equal(sign(stop('Hauptbahnhof')[0]), 'Schloss');
    assert.equal(sign(arrive), 'Schloss');
    assert.equal(sign(schloss), 'Hauptbahnhof');
    assert.equal(sign(leave), 'Hauptbahnhof');
    assert.equal(sign(paths[key].length - 1), 'Schloss');
  }
  const nine = turnsOf(paths['9'], map.routes['9']);
  assert.equal(signOf(1000, nine, '9', 9), 'Schloss');
  assert.equal(signOf(4900, nine, '9', 9), 'Griesheim');
  assert.deepEqual(turnsOf(paths.out, map.routes.out), []);
  assert.equal(terminalOf(routeKey({ line: '3', direction: 'back' }), 3), 'Hauptbahnhof');
});

test('Kesime girmiş tramvay, başında bekleyene yol vermeden çıkar', () => {
  const at = (key, vehicle, s, v) => { const r = runner(key, vehicle, 0, 'rain'); const next = r.trip.stops.findIndex((x) => x.target > s); return { ...r, trip: { ...r.trip, next, doors: 0, doorsWanted: false, motion: { ...r.trip.motion, s, v } } }; };
  let list = [at('3out', 'ST15', 1952, 8), at('9', 'ST12', 2900, 8)];
  let still = 0;
  for (let i = 0; i < 1200; i++) { list = list.map((r) => drive(r, roomOf(r, list))); still = Math.max(still, ...list.map((r) => r.still)); }
  assert.ok(still < 90, `${still}`); // durakta bekleyeni saymaz, kilitlenme sayar
  assert.ok(list[0].trip.motion.s > 2126 && list[1].trip.motion.s > 3012, JSON.stringify(list.map((r) => r.trip.motion.s)));
});

const CASES = [['out', 'round', 4, 'dry'], ['back', 'round', 0, 'snow'], ['round', 'round', 4, 'rain'], ['3out', '3lap', 6, 'rain'], ['3back', '3lap', 0, 'snow'], ['3round', '3lap', 6, 'dry']];
for (const [key, own, start, surface] of CASES) {
  test(`${key}: beş tramvay aynı anda değmeden ve kilitlenmeden gider`, () => {
    const me = runner(key, 'ST15', 0, surface);
    let list = [{ ...me, trip: toggleDoors(me.trip) }, runner(own, 'ST14', start, surface), { ...runner('8', 'ST13', 0, surface), away: 2 }, { ...runner('8back', 'ST12', 0, surface), away: 11 }, { ...runner('9', 'ST13', 0, surface), away: 20 }];
    let [least, still, done] = [Infinity, { t: 0 }, false];
    for (let i = 0; i < 10 * 1500; i++) {
      const live = list.filter((r) => r.away <= 0);
      list = list.map((r, k) => {
        if (r.away > 0) return { ...r, away: r.away > 0.1 ? r.away - 0.1 : isFree(r, live) ? 0 : 1 };
        if (k === 0 && done) return r;
        return drive(r, roomOf(r, live));
      });
      if (list[0].laps > 0) { done = true; break; }
      if (i % 3) continue;
      const now = list.filter((r) => r.away <= 0);
      now.forEach((a) => now.forEach((b) => { if (a !== b) least = Math.min(least, touching(a, b)); }));
      now.forEach((r) => { if (r.still > still.t) still = { t: r.still, key: r.key, s: Math.round(r.trip.motion.s), at: Math.round(i / 10), all: now.map((o) => [o.key, Math.round(o.trip.motion.s)]) }; });
    }
    assert.ok(done, `bitmedi ${JSON.stringify([list.map((r) => [r.key, Math.round(r.trip.motion.s), r.laps]), still])}`);
    assert.ok(least > 1.5, `en yakın ${least}`);
    assert.ok(still.t < 150, JSON.stringify(still));
  });
}
