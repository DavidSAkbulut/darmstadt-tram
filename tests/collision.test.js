import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Path } from '../js/sim/path.js';
import { buildLimits } from '../js/sim/limits.js';
import { zonesFor } from '../js/sim/route.js';
import { buildTrip, rateTrip, stepTrip, strikeTrip, toggleDoors } from '../js/sim/trip.js';
import { autopilot } from '../js/sim/autopilot.js';
import { VEHICLES } from '../js/sim/vehicles.js';
import { SPACE, bodyPoints, isNoseToNose, roomAhead, roomFor } from '../js/sim/ahead.js';
import { stepCars } from '../js/sim/traffic.js';
import { collideTrams, stepWreck, strikeCars, wreckPoints } from '../js/sim/collision.js';

const map = JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url)));
const half = () => 0.5;
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('Arkadan çarpmada momentum korunur, enerji artmaz', () => {
  const [a, b] = [{ v: 10, mass: 61 }, { v: 2, mass: 36 }];
  const r = collideTrams(a, b, 1);
  near(a.v * a.mass + b.v * b.mass, r.a * a.mass + r.b * b.mass);
  assert.ok(r.b > r.a && r.b < 10);
  assert.ok(a.mass * r.a ** 2 + b.mass * r.b ** 2 < a.mass * a.v ** 2 + b.mass * b.v ** 2);
});

test('Kafa kafaya çarpan tramvaylar durur, uzaklaşan tramvaya çarpılmaz', () => {
  const r = collideTrams({ v: 8, mass: 36 }, { v: 8, mass: 36 }, -1);
  assert.deepEqual([r.a, r.b], [0, 0]);
  assert.equal(collideTrams({ v: 3, mass: 36 }, { v: 5, mass: 36 }, 1).closing, 0);
});

const car = { li: 0, isBus: false, half: 2.2, x: 2, z: 0, dx: 0, dz: 1, y: 0, s: 0, v: 0, top: 10, isGone: false };
const tramAt = (v) => ({ v, mass: 40, points: Array.from({ length: 14 }, (_, i) => ({ x: -26 + i * 2, z: 0, dx: 1, dz: 0 })) });

test('Çarpılan araba savrulur, sürtünmeyle durur, sonra kaldırılır', () => {
  const { cars: [hit], hits } = strikeCars([car], [tramAt(10)]);
  assert.equal(hits.length, 1);
  near(hits[0].slow * 40, hit.wreck.vx * 1.4);
  assert.ok(hit.wreck.vx > 9 && hits[0].slow < 0.6);
  assert.equal(wreckPoints([hit]).length, 3);
  let c = hit;
  for (let i = 0; i < 240; i++) c = stepWreck(c, 1 / 60);
  assert.equal(c.v, 0);
  assert.ok(c.x > 8 && c.x < 20, String(c.x));
  for (let i = 0; i < 900 && !c.isGone; i++) c = stepWreck(c, 1 / 60);
  assert.ok(c.isGone && !c.wreck);
});

test('Merkezden uzak vuruş arabayı döndürür, yandaki arabaya değilmez', () => {
  const { cars: [hit] } = strikeCars([{ ...car, z: 1.8 }], [tramAt(10)]);
  assert.ok(Math.abs(hit.wreck.spin) > 1);
  assert.equal(strikeCars([{ ...car, x: -10, z: 2.3, dx: 1, dz: 0 }], [tramAt(10)]).hits.length, 0);
});

const route = map.routes.round;
const path = new Path(route.pts);
const limits = buildLimits(path, zonesFor(route));
const tripAt = (from, vehicle = 'ST12') => toggleDoors(buildTrip({ route, vehicle: VEHICLES[vehicle], limits, random: half, from }));

test('Sert çarpma puan götürür ve aracı durdurur, hafif değme kaza sayılmaz', () => {
  const trip = { ...tripAt(0), doors: 0, doorsWanted: false, motion: { ...tripAt(0).motion, v: 6 } };
  assert.equal(strikeTrip(trip, 5.9, 0.3).stats.crashes, 0);
  let hit = strikeTrip(trip, 5, 6);
  assert.equal(hit.events.at(-1).type, 'crash');
  assert.equal(rateTrip(hit).penalty, 20);
  for (let i = 0; i < 60 * 5; i++) hit = stepTrip(hit, { lever: 1, emergency: false }, path, 1 / 60, half);
  assert.equal(hit.motion.v, 0);
});

test('Tam turun sonu ile başı aynı perondur', () => {
  const [a, b] = [route.stops[0], route.stops.at(-1)].map((x) => path.at(x.b - 1.5));
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.3, String(Math.hypot(a.x - b.x, a.z - b.z)));
});

const placeAt = (trip, s) => ({ ...trip, doors: 0, doorsWanted: false, motion: { ...trip.motion, s } });

test('Duran tramvayın arkasında durulur', () => {
  const lead = { path, trip: placeAt(tripAt(0), 420) };
  let trip = placeAt(tripAt(0), 150);
  for (let i = 0; i < 60 * 90; i++) trip = stepTrip(trip, autopilot(trip, roomFor({ path, trip }, lead, false)), path, 1 / 60, half);
  const gap = 420 - lead.trip.vehicle.length - trip.motion.s;
  assert.ok(trip.motion.v < 0.05 && gap > SPACE - 1 && gap < SPACE + 4, `boşluk ${gap}`);
});

const drive = (runner, room) => {
  const pilot = autopilot(runner.trip, room);
  const ready = pilot.toggle ? toggleDoors(runner.trip) : runner.trip;
  let trip = ready;
  for (let k = 0; k < 6; k++) trip = stepTrip(trip, pilot, runner.path, 1 / 60, half);
  if (!trip.over || !runner.isLoop) return { ...runner, trip };
  return { ...runner, trip: { ...tripAt(0, trip.vehicle.id), doors: 1 } };
};

for (const [direction, from, delay] of [['out', 4, 0], ['back', 0, 0], ['round', 4, 0], ['round', 4, 100], ['out', 4, 60], ['round', 4, -130], ['back', 0, 45]]) {
  test(`${direction}: iki tramvay hiç değmez ve kilitlenmez (durak ${from}, gecikme ${delay} s)`, () => {
    const r = map.routes[direction];
    const own = new Path(r.pts);
    let player = { path: own, trip: toggleDoors(buildTrip({ route: r, vehicle: VEHICLES.ST15, limits: buildLimits(own, zonesFor(r)), random: half })) };
    let other = { path, trip: tripAt(from, 'ST14'), isLoop: true };
    let [least, stuck, worst] = [Infinity, 0, 0];
    for (let i = 0; !player.trip.over && i < 10 * 2400; i++) {
      const [mine, theirs] = [roomFor(player, other, false), roomFor(other, player, true)];
      if (i / 10 >= delay) player = drive(player, mine);
      if (i / 10 >= -delay) other = drive(other, theirs);
      least = Math.min(least, roomAhead(player.path, player.trip.motion.s, bodyPoints(other.path, other.trip)), roomAhead(path, other.trip.motion.s, bodyPoints(player.path, player.trip)));
      stuck = player.trip.motion.v < 0.05 && other.trip.motion.v < 0.05 && !player.trip.doorsWanted && !other.trip.doorsWanted ? stuck + 0.1 : 0;
      worst = Math.max(worst, stuck);
    }
    assert.ok(player.trip.over, `bitmedi: ${player.trip.motion.s} / ${other.trip.motion.s}`);
    assert.ok(least > 1.5, `en yakın ${least}`);
    assert.ok(worst < 40, `ikisi birden ${worst} s bekledi`);
  });
}

test('Duran tramvaya yaslanan araba da kaldırılır', () => {
  for (let k = 0; k < 40; k++) {
    let cars = [{ ...car, x: 1 + k * 0.01, z: k * 0.02, dx: Math.cos(k), dz: Math.sin(k) }];
    cars = strikeCars(cars, [tramAt(5)]).cars;
    for (let i = 0; i < 60 * 30 && !cars[0].isGone; i++) cars = strikeCars([stepWreck(cars[0], 1 / 60)], [tramAt(0)]).cars;
    assert.ok(cars[0].isGone, `deneme ${k}`);
  }
});

test('Kapısı açıkken duraktan itilen tramvay yoluna devam eder', () => {
  let trip = tripAt(0);
  for (let i = 0; i < 60 * 10; i++) trip = stepTrip(trip, autopilot(trip), path, 1 / 60, half);
  assert.equal(trip.doors, 1);
  trip = { ...trip, motion: { ...trip.motion, s: trip.motion.s + 12 } };
  const from = trip.motion.s;
  for (let i = 0; i < 60 * 120; i++) {
    const pilot = autopilot(trip);
    trip = stepTrip(pilot.toggle ? toggleDoors(trip) : trip, pilot, path, 1 / 60, half);
  }
  assert.ok(trip.motion.s > from + 100, String(trip.motion.s - from));
});

test('Çarpılan taraf puan kaybetmez', () => {
  const trip = tripAt(0);
  const hit = strikeTrip(trip, 2, 6, false);
  assert.equal(hit.stats.crashes, 0);
  assert.equal(hit.events.at(-1).type, 'crash');
});

test('Savrulan araba başka şeritteki aracı da durdurur', () => {
  const lane = { path: new Path([[0, 0], [200, 0]]), x: [], y: null };
  const wreck = { ...car, li: 9, x: 80, z: 1, wreck: { vx: 0, vz: 0, spin: 0, rest: -100 } };
  let cars = [{ ...car, x: 40, dx: 1, dz: 0, s: 40, v: 11, top: 12 }, wreck];
  for (let i = 0; i < 30 * 12; i++) cars = stepCars(cars, [lane], [], 1 / 30);
  assert.ok(cars[0].v < 0.1 && cars[0].x + cars[0].half < 80 - 2.2, String(cars[0].x));
});

test('Tramvayın yanına savrulan araba oyuncunun kusuru sayılmaz', () => {
  const tram = { ...tramAt(3), v: 3 };
  const slid = { ...car, x: -8, z: 1.9, dx: 1, dz: 0, v: 8, wreck: { vx: 0, vz: -8, spin: 0, rest: 0 } };
  const { hits } = strikeCars([slid], [tram]);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].isFault, false);
});

test('Kazalı araç kavşağın hemen arkasındaysa çizgide beklenir', () => {
  const lane = { path: new Path([[0, 0], [200, 0]]), x: [[40, 55, 0, 0, 1]], y: null };
  const node = { t: 0, hold: 0, release: 0 };
  const wreck = { ...car, li: 9, x: 59, z: 1, wreck: { vx: 0, vz: 0, spin: 0, rest: -100 } };
  let cars = [{ ...car, x: 10, z: 0, dx: 1, dz: 0, s: 10, v: 9, top: 11 }, wreck];
  for (let i = 0; i < 30 * 12; i++) cars = stepCars(cars, [lane], [node], 1 / 30);
  assert.ok(cars[0].s + cars[0].half <= 40.9, String(cars[0].s));
});

test('değmeden burun buruna duran tramvaylar kilitli sayılır, arka arkaya duranlar sayılmaz', () => {
  assert.equal(isNoseToNose(5.6, 5.1), true);
  assert.equal(isNoseToNose(0.2, 0.4), true);
  assert.equal(isNoseToNose(5.1, Infinity), false);
  assert.equal(isNoseToNose(9, 9), false);
});
