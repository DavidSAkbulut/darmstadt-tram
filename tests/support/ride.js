import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Path } from '../../js/sim/path.js';
import { buildLimits } from '../../js/sim/limits.js';
import { zonesFor } from '../../js/sim/route.js';
import { buildTrip, stepTrip, toggleDoors } from '../../js/sim/trip.js';
import { autopilot } from '../../js/sim/autopilot.js';
import { linkLanes } from '../../js/sim/lanes.js';
import { VEHICLES } from '../../js/sim/vehicles.js';
import { bodyPoints, roomAhead } from '../../js/sim/ahead.js';
import { CAR_WIDTH, blockers, claimOf, streetPoints } from '../../js/sim/yielding.js';
import { buildNodes, isDemanded, placeCars, stepCars, stepNode } from '../../js/sim/traffic.js';

export const map = JSON.parse(readFileSync(new URL(process.env.TRAM_MAP ?? '../../data/map.json', import.meta.url)));
export const paths = Object.fromEntries(Object.entries(map.routes).map(([k, r]) => [k, new Path(r.pts)]));
export const lanes = linkLanes(map.lanes.map((l) => ({ path: new Path(l.p), x: l.x, y: l.y ?? null, isFast: Boolean(l.fast) })));
export const half = () => 0.5;

export function newTrip(direction) {
  const route = map.routes[direction];
  return toggleDoors(buildTrip({ route, vehicle: VEHICLES.ST15, limits: buildLimits(paths[direction], zonesFor(route)), random: half }));
}

// Oto sürüşle bir sefer: hiçbir araç tramvaya değmez, trafik akar. Tek dosyada iki uzun sefer olur ki testler yan yana koşsun.
export function rideTest(direction) {
  test(`${direction}: hiçbir araç tramvaya çarpmaz, trafik kilitlenmez`, () => {
    const path = paths[direction];
    let trip = newTrip(direction);
    let nodes = buildNodes(map.nodes, lanes);
    let cars = placeCars(lanes, 0.42, (n) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1);
    let travelled = 0;
    let worst = { d: Infinity };
    for (let i = 0; !trip.over && i < 3600 * 15; i++) {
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
      const nose = path.at(s);
      const close = cars.filter((c) => !c.isGone && Math.abs(c.y) <= 2 && Math.hypot(c.x - nose.x, c.z - nose.z) < trip.vehicle.length + 30);
      for (let at = Math.max(0, s - trip.vehicle.length); at <= s; at += 2) {
        const p = path.at(at);
        for (const c of close) {
          const [dx, dz] = [c.x - p.x, c.z - p.z];
          const [along, side] = [Math.abs(dx * c.dx + dz * c.dz), Math.abs(dx * c.dz - dz * c.dx)];
          const d = Math.max(along - c.half, side - (c.isBus ? 1.25 : 0.95)); // tramvay noktasının araç kutusuna uzaklığı
          if (d < worst.d) worst = { d, t: Math.round(trip.time), s: Math.round(at), car: [Math.round(c.x), Math.round(c.z)], li: c.li, cs: Math.round(c.s), v: c.v };
        }
      }
    }
    assert.ok(trip.over, JSON.stringify([trip.time, trip.motion.s, path.length]));
    assert.ok(worst.d > 1.2, JSON.stringify(worst));
    assert.ok(travelled / cars.length / trip.time > 2, `ortalama hız ${travelled / cars.length / trip.time}`);
  });
}
