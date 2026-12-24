import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Path } from '../js/sim/path.js';
import { buildLimits } from '../js/sim/limits.js';
import { zonesFor } from '../js/sim/route.js';
import { buildTrip, stepTrip, toggleDoors, DOOR_WARNING } from '../js/sim/trip.js';
import { autopilot } from '../js/sim/autopilot.js';
import { heightAt, linkLanes } from '../js/sim/lanes.js';
import { VEHICLES } from '../js/sim/vehicles.js';
import { bodyPoints, roomAhead } from '../js/sim/ahead.js';
import { CAR_WIDTH, blockers, claimOf, streetPoints } from '../js/sim/yielding.js';
import { HALF, aspectOf, buildNodes, isDemanded, isOverlapping, placeCars, stepCars, stepNode } from '../js/sim/traffic.js';

const map = JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url)));
const paths = Object.fromEntries(Object.entries(map.routes).map(([k, r]) => [k, new Path(r.pts)]));
const lanes = linkLanes(map.lanes.map((l) => ({ path: new Path(l.p), x: l.x, y: l.y ?? null })));
const half = () => 0.5;

function newTrip(direction) {
  const route = map.routes[direction];
  return toggleDoors(buildTrip({ route, vehicle: VEHICLES.ST15, limits: buildLimits(paths[direction], zonesFor(route)), random: half }));
}

test('Tramvay isteyince ışık sarıdan kırmızıya döner, geçince yeniden açılır', () => {
  const [node] = buildNodes([[0, 0]], [{ x: [[10, 20, 0, 0, 1]] }]);
  const run = (n, wanted, seconds) => Array.from({ length: Math.round(seconds * 10) }).reduce((m) => stepNode(m, wanted, 0.1), n);
  assert.equal(aspectOf(node, 0, true), 'green');
  assert.equal(aspectOf(run(node, true, 1), 0, true), 'amber');
  const held = run(node, true, 5);
  assert.equal(aspectOf(held, 0, true), 'red');
  assert.equal(aspectOf(held, 0, false), 'green', 'raydan geçmeyen şerit durmaz');
  assert.equal(aspectOf(run(held, false, 3), 0, true), 'green');
});

for (const [name, reach] of Object.entries(HALF)) test(`${name}: araç kırmızıda çizginin önünde durur, yeşilde devam eder`, () => {
  const lane = { path: new Path([[0, 0], [200, 0]]), x: [[100, 112, 0, 0, 1]], y: null };
  let node = stepNode(buildNodes([[106, 0]], [lane])[0], true, 5);
  let cars = [{ li: 0, half: reach, s: 40, v: 11, top: 12, x: 40, z: 0, dx: 1, dz: 0, y: 0, isGone: false }];
  const run = (seconds, wanted) => { for (let i = 0; i < seconds * 30; i++) { node = stepNode(node, wanted, 1 / 30); cars = stepCars(cars, [lane], [node], 1 / 30); } };
  run(15, true);
  assert.ok(cars[0].v < 0.1 && cars[0].s + reach <= 100.3 && cars[0].s + reach > 94, JSON.stringify(cars[0]));
  run(8, false);
  assert.ok(cars[0].s > 112 || cars[0].isGone);
});

test('Citytunnel şeritleri yer altına iner, kesintisizdir', () => {
  const deep = lanes.filter((l) => l.y);
  assert.ok(deep.length >= 2);
  for (const lane of deep) {
    assert.ok(Math.abs(lane.y[0]) < 0.01 && lane.y.at(-1) < -5);
    for (let s = 1; s < lane.path.length; s++) assert.ok(Math.abs(heightAt(lane, s) - heightAt(lane, s - 1)) < 0.2, `s ${s}`);
  }
});

test('Dönüş yolu Schloss ile Luisenplatz arasında gidiş rayını kullanmaz', () => {
  const [out, back] = [paths.out, paths.back];
  const [from, to] = [map.routes.back.stops[0], map.routes.back.stops[1]].map((x) => x.s);
  const outPoints = Array.from({ length: Math.floor(out.length) }, (_, s) => out.at(s));
  let shared = 0;
  for (let s = from; s < to; s++) {
    const p = back.at(s);
    if (outPoints.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 1.2 && o.dx * p.dx + o.dz * p.dz < -0.9)) shared++;
  }
  assert.ok(shared < 10, `${shared} m karşı yönün rayında`); // makas kesişimi birkaç metre sürer
});

for (const direction of ['out', 'back', 'round', '3round', '1', '1back', '9']) {
  test(`${direction}: hiçbir araç tramvaya çarpmaz, trafik kilitlenmez`, () => {
    const path = paths[direction];
    let trip = newTrip(direction);
    let nodes = buildNodes(map.nodes, lanes);
    let cars = placeCars(lanes, 0.42, (n) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1);
    let travelled = 0;
    let worst = { d: Infinity };
    for (let i = 0; !trip.over && i < 1800 * 15; i++) {
      const pilot = autopilot(trip, roomAhead(path, trip.motion.s, streetPoints(cars), CAR_WIDTH));
      if (pilot.toggle) trip = toggleDoors(trip);
      for (let k = 0; k < 4; k++) trip = stepTrip(trip, pilot, path, 1 / 60, half);
      const claim = claimOf(path, trip);
      const queued = blockers([claim], cars, lanes);
      nodes = nodes.map((n, k) => stepNode(n, isDemanded(n, claim.points), 1 / 15, queued.filter((q) => q.node === k).map((q) => q.li)));
      cars = stepCars(cars, lanes, nodes, 1 / 15, [{ points: bodyPoints(path, trip) }]);
      travelled += cars.reduce((sum, c) => sum + c.v / 15, 0);
      if (i % 3) continue;
      const { s } = trip.motion;
      for (let at = Math.max(0, s - trip.vehicle.length); at <= s; at += 2) {
        const p = path.at(at);
        for (const c of cars) {
          if (c.isGone || c.y < -2) continue;
          const [dx, dz] = [c.x - p.x, c.z - p.z];
          const [along, side] = [Math.abs(dx * c.dx + dz * c.dz), Math.abs(dx * c.dz - dz * c.dx)];
          const d = Math.max(along - c.half, side - (c.isBus ? 1.25 : 0.95)); // tramvay noktasının araç kutusuna uzaklığı
          if (d < worst.d) worst = { d, t: Math.round(trip.time), s: Math.round(at), car: [Math.round(c.x), Math.round(c.z)], li: c.li, cs: Math.round(c.s), v: c.v };
        }
      }
    }
    assert.ok(trip.over);
    assert.ok(worst.d > 1.2, JSON.stringify(worst));
    assert.ok(travelled / cars.length / trip.time > 2, `ortalama hız ${travelled / cars.length / trip.time}`);
  });
}

test('Kapılar uyarı süresi bitmeden kapanmaya başlamaz', () => {
  const path = paths.out;
  const idle = { lever: -0.4, emergency: false };
  let trip = newTrip('out');
  for (let i = 0; i < 60 * 90 && trip.stops[0].waiting + trip.stops[0].leaving > 0; i++) trip = stepTrip(trip, idle, path, 1 / 60, half);
  trip = toggleDoors(trip);
  const run = (seconds) => { for (let i = 0; i < seconds * 60; i++) trip = stepTrip(trip, idle, path, 1 / 60, half); };
  run(DOOR_WARNING - 0.1);
  assert.equal(trip.doors, 1);
  run(0.6);
  assert.ok(trip.doors < 1);
});

test('Araçlar iç içe geçmez', () => {
  const random = (n) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
  let nodes = buildNodes(map.nodes, lanes);
  let cars = placeCars(lanes, 0.42, random);
  const clashes = new Map();
  for (let i = 0; i < 300 * 15; i++) {
    nodes = nodes.map((n) => stepNode(n, false, 1 / 15));
    cars = stepCars(cars, lanes, nodes, 1 / 15);
    if (i % 5) continue;
    const shown = cars.filter((c) => !c.isGone);
    shown.forEach((a, k) => shown.slice(k + 1).forEach((b) => { if (isOverlapping(a, b, -0.8)) { const key = `${a.li}-${b.li} @${Math.round(a.x / 20) * 20},${Math.round(a.z / 20) * 20}`; clashes.set(key, (clashes.get(key) ?? 0) + 1); } }));
  }
  assert.equal(clashes.size, 0, JSON.stringify([...clashes].slice(0, 12)));
});
