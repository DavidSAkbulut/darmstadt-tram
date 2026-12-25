import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WHOLE_ROUTES } from '../js/sim/lines.js';
import { Path } from '../js/sim/path.js';
import { START, buildPlan, choicesAfter, choose, extend, replan, startPlan, switchAhead } from '../js/sim/free.js';
import { buildTrip, stepTrip, toggleDoors } from '../js/sim/trip.js';
import { autopilot } from '../js/sim/autopilot.js';
import { VEHICLES } from '../js/sim/vehicles.js';

const { free: net, routes } = JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url)));
const half = () => 0.5;
const hash = (n) => Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
const newTrip = (plan) => toggleDoors(buildTrip({ route: plan, vehicle: VEHICLES.ST12, limits: plan.limits, random: half, isFree: true }));

const lengthOf = (e) => new Path(net[e].p).length;
// Bir parçadan, adı verilen durağın bulunduğu ilk parçaya kadar en kısa yol
function edgesTo(from, name) {
  const search = (ways, seen) => {
    const [way, ...rest] = [...ways].sort((a, b) => a.length - b.length);
    const last = way.list.at(-1);
    if (way.list.length > 1 && net[last].stops.some((x) => x.name === name)) return way.list;
    if (seen.has(last)) return search(rest, seen);
    return search([...rest, ...net[last].next.map((e) => ({ list: [...way.list, e], length: way.length + lengthOf(e) }))], new Set([...seen, last]));
  };
  return search([{ list: [from], length: 0 }], new Set());
}
const SOUTH_WAY = edgesTo(START.edge, 'Berliner Allee').at(-1); // Rheinstraße'den Luisenplatz'a giden kol

test('Ağda çıkmaz yoktur ve parçalar birbirine değer', () => {
  net.forEach((e, i) => {
    assert.ok(e.next.length >= 1, `parça ${i} bitiyor`);
    e.next.forEach((n) => assert.deepEqual(net[n].p[0], e.p.at(-1)));
  });
  net.forEach((_, i) => { const sides = choicesAfter(net, i).map((c) => c.side); assert.equal(new Set(sides).size, sides.length); assert.ok(sides.includes('straight')); });
});

test('Ağ haritanın içinde kalır', () => {
  const all = [...WHOLE_ROUTES, '3lap'].flatMap((k) => routes[k].pts);
  const far = (q) => Math.min(...all.map((p) => Math.hypot(p[0] - q[0], p[1] - q[1])));
  net.forEach((e) => e.p.filter((_, i) => i % 8 === 0).forEach((q) => assert.ok(far(q) < 60, `${q}`)));
});

test('Luisenplatz’ta durup Schloss’a uğramadan Willy-Brandt-Platz’a dönülür', () => {
  const list = edgesTo(SOUTH_WAY, 'Schloss').slice(0, -2); // Luisenplatz'ta doğuya giden kol seçili
  const plan = buildPlan(net, [...list, net[list.at(-1)].next[0]]);
  const s = plan.ends[list.length - 2] - 60;
  const ahead = switchAhead(net, plan, s);
  assert.deepEqual(ahead.options.map((o) => o.to), ['Willy-Brandt-Platz', 'Schloss']);
  const other = ahead.options.find((o) => o.side !== ahead.side);
  const turned = choose(net, plan, s, other.side);
  assert.deepEqual(turned.stops.filter((x) => x.b > s).slice(0, 2).map((x) => x.name), ['Luisenplatz', 'Willy-Brandt-Platz']);
  const home = net.findIndex((e) => e.next.length > 1 && e.stops.some((x) => x.name === 'Schloss')); // şehre dönen kol
  const west = buildPlan(net, edgesTo(home, 'Luisenplatz').slice(1));
  assert.equal(west.stops[0].name, 'Luisenplatz', 'ters yönde de durulur');
  assert.equal(choose(net, plan, s, ahead.side), plan, 'seçili yön planı değiştirmez');
});

test('Yön değişince tramvayın altındaki yol yerinden oynamaz', () => {
  const list = edgesTo(START.edge, 'Schloss');
  const plan = buildPlan(net, list);
  const fork = list.findLastIndex((e, i) => i < list.length - 1 && net[e].next.length > 1);
  const s = plan.ends[fork] - 8;
  const ahead = switchAhead(net, plan, s);
  const turned = choose(net, plan, s, ahead.options.find((o) => o.side !== ahead.side).side);
  assert.notEqual(turned, plan);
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
