import test from 'node:test';
import assert from 'node:assert/strict';
import { YIELD_SPEED, isInWay } from '../js/sim/cat.js';
import { autopilot } from '../js/sim/autopilot.js';
import { rateTrip, stepTrip, toggleDoors } from '../js/sim/trip.js';
import { runner } from './support/fleet.js';

const DT = 1 / 60;
const NAME = 'Katharinenstraße';
const clear = (cat) => Math.abs(cat.x) > 1.45; // tramvayın yarı eni ve payı

// Tramvayı durağa yaklaşırken verilen hızla bırakır
function approach(key, { v = 13.5, surface = 'dry', hasCat = true } = {}) {
  const r = runner(key, 'ST15', 0, surface);
  const next = r.trip.stops.findIndex((x) => x.name === NAME);
  const stops = r.trip.stops.map((x, i) => (i < next ? { ...x, served: true } : x));
  const s = r.trip.stops[next].start - 300;
  return { ...r, trip: { ...r.trip, hasCat, next, stops, signals: [], motion: { ...r.trip.motion, s, v } } };
}

// Durağa kadar sürer; drive her adımda kolu verir
function ride(r, drive) {
  let { trip } = r;
  const seen = { types: [], struck: false, cat: null };
  const end = trip.stops[trip.next].target - 5;
  for (let i = 0; i < 60 * 180 && trip.motion.s < end; i++) {
    trip = stepTrip(trip, { emergency: false, ...drive(trip) }, r.path, DT, () => 0.5);
    seen.types.push(...trip.events.map((e) => e.type).filter((t) => t.startsWith('cat') || t === 'harsh'));
    if (trip.cat && Math.abs(trip.cat.s - trip.motion.s) < 0.6 && !clear(trip.cat)) seen.struck = true;
    seen.cat = trip.cat ?? seen.cat;
  }
  assert.ok(trip.motion.s >= end, 'tramvay durağa varmadı');
  return { ...seen, trip };
}
const steady = (v) => (trip) => ({ lever: trip.motion.v < v ? 0.5 : -0.1 });

for (const key of ['1out', '1back', '7out', '8back']) {
  test(`${key}: yavaşlayan sürücü kediyi ürkütmez, puanı düşmez`, () => {
    const { types, struck, trip } = ride(approach(key), (t) => autopilot(t));
    assert.deepEqual(types, ['catAhead', 'catSafe']);
    assert.ok(!struck);
    assert.equal(rateTrip(trip).penalties.cats, 0);
  });

  test(`${key}: yavaşlamayan sürücü puan kaybeder, kedi yine de kaçar`, () => {
    const { types, struck, trip } = ride(approach(key), steady(13.5));
    assert.deepEqual(types.filter((t) => t !== 'harsh'), ['catAhead', 'catScared']);
    assert.ok(!struck);
    assert.equal(trip.stats.cats, 1);
    const lost = rateTrip({ ...trip, stats: { ...trip.stats, cats: 0 } }).total - rateTrip(trip).total;
    assert.ok(lost > 0 || rateTrip(trip).total === 0);
    assert.equal(rateTrip(trip).penalty, 10);
  });
}

for (const surface of ['rain', 'snow']) {
  test(`${surface}: kaygan rayda da rahat frenle yavaşlanır`, () => {
    const { types, struck } = ride(approach('1out', { surface }), (t) => autopilot(t));
    assert.deepEqual(types, ['catAhead', 'catSafe']);
    assert.ok(!struck);
  });
}

test('Kedi yalnız oyuncunun tramvayında ve durakta bir kez çıkar', () => {
  assert.deepEqual(ride(approach('1out', { hasCat: false }), steady(13.5)).types, []);
  assert.equal(ride(approach('1out'), steady(YIELD_SPEED - 1)).types.filter((t) => t === 'catAhead').length, 1);
});

test('Yol verildikten sonra kedi önde sayılmaz ve karşı kaldırıma varır', () => {
  const { cat } = ride(approach('1out'), (t) => autopilot(t));
  assert.ok(!isInWay(cat) && cat.phase === 'rest' && cat.x > 3);
});

function wholeTrip(hasCat) {
  const r = runner('1back', 'ST15');
  let trip = toggleDoors({ ...r.trip, hasCat });
  const types = [];
  for (let i = 0; i < 60 * 60 * 60 && !trip.over; i++) {
    const pilot = autopilot(trip);
    trip = stepTrip(pilot.toggle ? toggleDoors(trip) : trip, pilot, r.path, DT, () => 0.5);
    types.push(...trip.events.map((e) => e.type).filter((t) => t.startsWith('cat')));
  }
  return { types, total: rateTrip(trip).total };
}

test('Baştan sona oto sürüşte kediye yol vermek puan kaybettirmez', () => {
  const [without, withCat] = [wholeTrip(false), wholeTrip(true)];
  assert.deepEqual(withCat.types, ['catAhead', 'catSafe']);
  assert.ok(withCat.total >= without.total - 1, `${without.total} ${withCat.total}`);
});
