import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { START, buildPlan, choicesAfter, choose, extend, replan, startPlan, switchAhead } from '../js/sim/free.js';
import { buildTrip, stepTrip, toggleDoors } from '../js/sim/trip.js';
import { autopilot } from '../js/sim/autopilot.js';
import { VEHICLES } from '../js/sim/vehicles.js';

const { free: net, routes } = JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url)));
const half = () => 0.5;
const hash = (n) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
const newTrip = (plan) => toggleDoors(buildTrip({ route: plan, vehicle: VEHICLES.ST12, limits: plan.limits, random: half, isFree: true }));

test('Ağda çıkmaz yoktur ve parçalar birbirine değer', () => {
  net.forEach((e, i) => {
    assert.ok(e.next.length >= 1, `parça ${i} bitiyor`);
    e.next.forEach((n) => assert.deepEqual(net[n].p[0], e.p.at(-1)));
  });
  net.forEach((_, i) => { const sides = choicesAfter(net, i).map((c) => c.side); assert.equal(new Set(sides).size, sides.length); assert.ok(sides.includes('straight')); });
});

test('Ağ haritanın içinde kalır', () => {
  const all = Object.entries(routes).filter(([k]) => ['round', '3lap'].includes(k)).flatMap(([, r]) => r.pts);
  const far = (q) => Math.min(...all.map((p) => Math.hypot(p[0] - q[0], p[1] - q[1])));
  net.forEach((e) => e.p.filter((_, i) => i % 8 === 0).forEach((q) => assert.ok(far(q) < 60, `${q}`)));
});

test('Luisenplatz’ta durup Schloss’a uğramadan Willy-Brandt-Platz’a dönülür', () => {
  const list = [START.edge, 0];
  const plan = buildPlan(net, [...list, 10]);
  const s = plan.ends[1] - 60;
  const ahead = switchAhead(net, plan, s);
  assert.deepEqual(ahead.options.map((o) => o.to), ['Willy-Brandt-Platz', 'Schloss']);
  const other = ahead.options.find((o) => o.side !== ahead.side);
  const turned = choose(net, plan, s, other.side);
  assert.deepEqual(turned.stops.filter((x) => x.b > s).slice(0, 2).map((x) => x.name), ['Luisenplatz', 'Willy-Brandt-Platz']);
  const west = buildPlan(net, [12, 11]);
  assert.equal(west.stops[0].name, 'Luisenplatz', 'ters yönde de durulur');
  assert.equal(choose(net, plan, s, ahead.side), plan, 'seçili yön planı değiştirmez');
});

test('Yön değişince tramvayın altındaki yol yerinden oynamaz', () => {
  const plan = buildPlan(net, [START.edge, 0, 10, 17, 19]);
  const s = plan.ends[1] - 8;
  const turned = choose(net, plan, s, switchAhead(net, plan, s).options.find((o) => o.edge === 9).side);
  for (let at = s - 40; at <= s; at += 4) { const [p, q] = [plan.path.at(at), turned.path.at(at)]; assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 0.15, `${at}`); }
});

test('Rastgele makaslarla yarım saat: sefer bitmez, duraklar sırayla gelir', () => {
  let plan = startPlan(net);
  let trip = newTrip(plan);
  const seen = new Set();
  let last = -1;
  for (let i = 0; i < 30 * 60 * 10; i++) {
    const { s } = trip.motion;
    const ahead = switchAhead(net, plan, s);
    if (ahead && ahead.distance < 100 && ahead.index !== last) {
      last = ahead.index;
      const next = choose(net, plan, s, ahead.options[Math.floor(hash(i) * ahead.options.length)].side);
      if (next !== plan) { plan = next; trip = replan(trip, plan, half); }
    }
    const longer = extend(net, plan, s);
    if (longer !== plan) { plan = longer; trip = replan(trip, plan, half); }
    const pilot = autopilot(trip);
    if (pilot.toggle) trip = toggleDoors(trip);
    for (let k = 0; k < 6; k++) trip = stepTrip(trip, pilot, plan.path, 1 / 60, half);
    assert.ok(!trip.over);
    if (trip.doors > 0) seen.add(trip.stops[trip.next].name);
  }
  assert.ok(trip.motion.s > 5000, `${trip.motion.s}`);
  assert.equal(trip.stats.missed, 0);
  assert.ok(trip.stops.slice(0, trip.next).every((x) => x.served), JSON.stringify(trip.stops.slice(0, trip.next).filter((x) => !x.served).map((x) => x.name)));
  assert.ok(seen.size >= 6, [...seen].join());
});
