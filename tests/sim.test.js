import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Path } from '../js/sim/path.js';
import { VEHICLES, VEHICLE_IDS } from '../js/sim/vehicles.js';
import { GRIP, brakingDistance, initialMotion, stepMotion } from '../js/sim/physics.js';
import { buildLimits, limitFor, nextLimit } from '../js/sim/limits.js';
import { buildSignals, nextSignal, passSignals, stepSignals } from '../js/sim/signals.js';
import { buildTrip, gradeAt, rateTrip, stepTrip, toggleDoors } from '../js/sim/trip.js';
import { autopilot } from '../js/sim/autopilot.js';
import { zonesFor } from '../js/sim/route.js';

const map = JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url), 'utf8'));
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const DT = 1 / 30;
const flat = { grade: 0, curvature: 0, passengers: 0, surface: 'dry' };
const run = (vehicle, controls, env, state, until, max = 200) => {
  let t = 0;
  while (!until(state) && t < max) { state = stepMotion(state, { vehicle, tractionLocked: false, emergency: false, ...controls }, env, DT); t += DT; }
  return { state, t };
};
const setup = (direction, id, seed = 5, surface = 'dry') => {
  const route = map.routes[direction];
  const path = new Path(route.pts);
  const limits = buildLimits(path, zonesFor(route));
  return { path, trip: buildTrip({ route, vehicle: VEHICLES[id], limits, random: seeded(seed), surface }) };
};

test('Path: uzunluk, konum ve sağ viraj işareti', () => {
  const p = new Path([[0, 0], [10, 0], [10, 10]]);
  assert.equal(p.length, 20);
  assert.deepEqual([p.at(5).x, p.at(5).z], [5, 0]);
  assert.equal(p.at(25).z, 15);
  assert.ok(p.curvature(10) > 0);
  assert.throws(() => new Path([[0, 0]]));
});

test('Araçlar 50 km/h hıza makul sürede ulaşır, 70 sınırını aşmaz', () => {
  for (const id of VEHICLE_IDS) {
    const v = VEHICLES[id];
    const { t } = run(v, { lever: 1 }, flat, initialMotion(0), (x) => x.v * 3.6 >= 50);
    assert.ok(t > 11 && t < 26, `${id} ${t}`);
    const top = run(v, { lever: 1 }, flat, initialMotion(0), () => false, 150).state;
    assert.ok(top.v * 3.6 < 71, id);
  }
});

test('Acil fren servis freninden, kuru ray ıslaktan kısa durur', () => {
  const v = VEHICLES.ST15;
  const go = (c, surface = 'dry') => run(v, c, { ...flat, surface }, { ...initialMotion(0), v: 50 / 3.6 }, (x) => x.v === 0).state.s;
  const service = go({ lever: -1 });
  const emergency = go({ lever: 0, emergency: true });
  assert.ok(emergency < service);
  const [rain, snow] = ['rain', 'snow'].map((x) => go({ lever: 0, emergency: true }, x));
  assert.ok(rain > emergency && snow > rain);
  assert.ok(emergency > brakingDistance(50 / 3.6, v.emergency) * 0.9);
});

test('Duran araç yokuşta geri kaymaz ve durum değiştirilmez', () => {
  const s0 = Object.freeze(initialMotion(100));
  const { state } = run(VEHICLES.ST13, { lever: 0 }, { ...flat, grade: 0.02 }, s0, () => false, 5);
  assert.equal(state.s, 100);
  assert.equal(s0.v, 0);
});

test('Hız sınırları virajdan hesaplanır, araç arkası çıkana kadar sürer', () => {
  for (const d of ['out', 'back', 'round', '3out', '3back', '3round']) {
    const path = new Path(map.routes[d].pts);
    const limits = buildLimits(path, zonesFor(map.routes[d]));
    assert.equal(limits[0].from, 0);
    limits.forEach((g, i) => i && assert.equal(g.from, limits[i - 1].to));
    assert.ok(limits.some((g) => g.limit >= 50) && limits.some((g) => g.limit <= 25));
  }
  const segs = [{ from: 0, to: 100, limit: 20 }, { from: 100, to: 300, limit: 50 }];
  assert.equal(limitFor(segs, 120, 30), 20);
  assert.equal(limitFor(segs, 140, 30), 50);
  assert.equal(nextLimit(segs, 50, 20).limit, 50);
  assert.equal(nextLimit(segs, 150, 50), null);
});

test('Sinyal: talep, geçiş izni ve ihlal', () => {
  let g = buildSignals([[200, 210]]);
  const far = { front: 0, length: 28, blockedUntil: null };
  assert.equal(stepSignals(g, far, 30, () => 0)[0].aspect, 'F0');
  const near = { ...far, front: 100 };
  assert.equal(stepSignals(g, { ...near, blockedUntil: 150 }, 1, () => 0)[0].wait, null);
  g = stepSignals(stepSignals(g, near, 1, () => 0), near, 5, () => 0);
  assert.equal(g[0].aspect, 'F1');
  assert.equal(passSignals(g, 196).violated.length, 0);
  assert.equal(passSignals(buildSignals([[200, 210]]), 196).violated.length, 1);
  assert.equal(nextSignal(g, 100).id, 0);
  assert.equal(stepSignals(passSignals(g, 196).signals, { ...near, front: 260 }, 1, () => 0)[0].aspect, 'F0');
});

test('Kapılar yalnız peronda ve dururken açılır, açıkken çekiş kilitlidir', () => {
  const { trip, path } = setup('out', 'ST14');
  const away = { ...trip, motion: { ...trip.motion, s: trip.motion.s + 40 } };
  assert.equal(toggleDoors(away).events[0].type, 'offPlatform');
  assert.equal(toggleDoors({ ...trip, motion: { ...trip.motion, v: 2 } }).events[0].type, 'moving');
  let t = toggleDoors(trip);
  for (let i = 0; i < 90; i++) t = stepTrip(t, { lever: 1, emergency: false }, path, DT, seeded(1));
  assert.equal(t.doors, 1);
  assert.equal(t.motion.v, 0);
  assert.ok(t.passengers > 0);
});

test('Durağı atlamak ve sinyali çiğnemek puanı düşürür', () => {
  const { trip, path } = setup('out', 'ST13');
  let t = trip;
  const rnd = seeded(3);
  for (let i = 0; i < 30 * 600 && !t.over; i++) t = stepTrip(t, { lever: 1, emergency: false }, path, DT, rnd);
  assert.ok(t.over && t.stats.missed >= 4 && t.stats.overspeed > 20);
  assert.ok(rateTrip(t).total < 45);
});

test('Tam tur Schloss halkasından dönüp Hauptbahnhof\'ta biter', () => {
  const { stops } = setup('round', 'ST15').trip;
  assert.deepEqual(stops.map((x) => x.name), ['Hauptbahnhof', 'Berliner Allee', 'Rhein-/Neckarstraße', 'Luisenplatz', 'Kongresszentrum', 'Schloss', 'Luisenplatz', 'Rhein-/Neckarstraße', 'Berliner Allee', 'Hauptbahnhof', 'Hauptbahnhof']);
  stops.forEach((x, i) => i && assert.ok(x.target > stops[i - 1].target));
  const { path } = setup('round', 'ST15');
  for (let s = 0; s < path.length; s += 4) assert.ok(Math.abs(path.curvature(s, 6)) < 1 / 13, `keskin viraj ${s}`);
});

// Aracı bir durağın işaretine göre belirli bir sapmayla durdurur.
const parkAt = (index, offset) => {
  const { path, trip } = setup('out', 'ST14');
  const s = trip.stops[index].target + offset;
  const stops = trip.stops.map((x, i) => (i < index ? { ...x, served: true, waiting: 0 } : x));
  return { path, trip: { ...trip, stops, next: index, passengers: 40, motion: { ...trip.motion, s, v: 0 } } };
};
const hold = (trip, path, seconds, controls = () => ({ lever: -0.4, emergency: false })) => {
  const random = seeded(3); const events = [];
  for (let t = 0; t < seconds; t += DT) { trip = stepTrip(trip, controls(trip), path, DT, random); events.push(...trip.events); }
  return { trip, events };
};

test('İşareti 4 m geçen araçta yolcu değişimi tamamlanır', () => {
  for (const index of [1, 4]) {
    const { path, trip } = parkAt(index, 4);
    const isLast = index === trip.stops.length - 1;
    const { trip: after, events } = hold(toggleDoors(trip), path, 90);
    assert.equal(after.next, index);
    assert.equal(after.stops[index].leaving + after.stops[index].waiting, 0);
    assert.equal(after.over, isLast);
    assert.equal(events.filter((e) => e.type === 'finished').length, isLast ? 1 : 0);
  }
});

test('Durağı kaçıran araca sonraki sinyal yine de açılır', () => {
  const { path, trip } = parkAt(2, 22);
  const signal = nextSignal(trip.signals, trip.motion.s);
  const { trip: after } = hold(trip, path, 40);
  assert.equal(after.signals.find((g) => g.id === signal.id).aspect, 'F1');
});

test('Oto sürüş durağı aşmış araçta takılmaz', () => {
  for (const offset of [4, 10, 20]) {
    const { path, trip } = parkAt(1, offset);
    let current = trip; const random = seeded(3);
    for (let t = 0; t < 200; t += DT) {
      const pilot = autopilot(current);
      if (pilot.toggle) current = toggleDoors(current);
      current = stepTrip(current, pilot, path, DT, random);
    }
    assert.equal(current.stops[1].served, offset <= 6, `sapma ${offset}`);
    assert.ok(current.motion.s > trip.motion.s + 100, `sapma ${offset}`);
  }
});

test('Eğim Hbf → Luisenplatz yönünde yokuş yukarıdır', () => {
  assert.ok(gradeAt(setup('out', 'ST12').trip.elevation, 400) > 0.005);
  assert.ok(gradeAt(setup('back', 'ST12').trip.elevation, 900) < -0.005);
  assert.equal(gradeAt([[0, 1], [10, 2]], 50), 0);
});

for (const direction of ['out', 'back', 'round', '3out', '3back', '3round']) {
  for (const id of VEHICLE_IDS) {
    test(`Tam sefer ${direction} ${id}: bütün duraklar, ihlalsiz, tarifeye yakın`, () => {
      const { trip, path } = setup(direction, id, 11, id === 'ST13');
      const rnd = seeded(21);
      let t = trip;
      while (!t.over && t.time < 3600) {
        const c = autopilot(t);
        if (c.toggle) t = toggleDoors(t);
        t = stepTrip(t, c, path, DT, rnd);
      }
      const r = rateTrip(t);
      const info = JSON.stringify({ time: Math.round(t.time), r, stats: t.stats, stops: t.stops.map((x) => [x.name, x.due, Math.round(x.arrived), x.error]) });
      assert.ok(t.over && t.stops.every((x) => x.served), info);
      assert.equal(t.stats.signals, 0, info);
      assert.ok(t.stats.overspeed < 1, info);
      assert.equal(t.passengers, 0, info);
      assert.ok(r.total >= 75, info);
    });
  }
}

test('Sinyal hiçbir hatta durak işaretinin üstüne gelmez', () => {
  for (const [key, route] of Object.entries(map.routes)) {
    const { stops, signals } = buildTrip({ route, vehicle: VEHICLES.ST14, limits: [], random: () => 0.5 });
    for (const x of stops) for (const g of signals) assert.ok(g.s <= x.target - 3 || g.s >= x.target + 3, `${key} ${x.name}: ${(g.s - x.target).toFixed(1)}`);
  }
});

test('Kaygan ray: tam kol tekerleği kaydırır, ölçülü kol daha iyi hızlanır ve durur', () => {
  for (const id of VEHICLE_IDS) {
    const v = VEHICLES[id];
    for (const surface of ['rain', 'snow']) {
      const env = { ...flat, surface };
      const gain = (lever) => run(v, { lever }, env, initialMotion(0), () => false, 4).state;
      const [full, gentle] = [gain(1), gain((GRIP[surface].drive * 0.95) / v.accel)];
      assert.ok(full.isSlipping && !gentle.isSlipping && gentle.v > full.v, `${id} ${surface}`);
      const stop = (lever) => run(v, { lever }, env, { ...initialMotion(0), v: 10 }, (x) => x.v === 0).state;
      assert.ok(stop(-1).s > stop((-GRIP[surface].brake * 0.95) / v.brake).s, `${id} ${surface}`);
      assert.equal(stop(-1).isSlipping, false);
    }
    assert.equal(run(v, { lever: 1 }, flat, initialMotion(0), () => false, 4).state.isSlipping, false);
  }
});

test('Kaygan rayda oto sürüş kaydırmadan bütün duraklara yanaşır; kayan oyuncu uyarı alır', () => {
  for (const surface of ['rain', 'snow']) {
    for (const [id, direction] of VEHICLE_IDS.flatMap((x) => [[x, 'out'], [x, 'back']])) {
      let { path, trip } = setup(direction, id, 5, surface);
      let slips = 0;
      for (let i = 0; !trip.over && i < 900 * 30; i++) {
        const pilot = autopilot(trip);
        if (pilot.toggle) trip = toggleDoors(trip);
        trip = stepTrip(trip, pilot, path, DT, seeded(9));
        slips += trip.events.filter((e) => e.type === 'slip').length;
      }
      assert.ok(trip.over, `${id} ${surface}`);
      assert.equal(trip.stats.missed + trip.stats.signals + slips, 0, `${id} ${surface}`);
    }
  }
  let { path, trip } = setup('out', 'ST15', 5, 'snow');
  const events = [];
  for (let i = 0; i < 90; i++) { trip = stepTrip(trip, { lever: 1, emergency: false }, path, DT, seeded(9)); events.push(...trip.events.map((e) => e.type)); }
  assert.equal(events.filter((e) => e === 'slip').length, 1);
});

test('Oto sürüşte kol titremez', () => {
  for (const [id, surface] of [['ST15', 'dry'], ['ST12', 'rain'], ['ST13', 'snow']]) {
    const route = map.routes.round;
    const own = new Path(route.pts);
    let trip = toggleDoors(buildTrip({ route, vehicle: VEHICLES[id], limits: buildLimits(own, zonesFor(route)), surface, random: () => 0.5 }));
    let [lever, way, turns, ticks] = [0, 0, 0, 0];
    while (!trip.over && ticks < 60 * 1200) {
      const pilot = autopilot(trip);
      trip = stepTrip(pilot.toggle ? toggleDoors(trip) : trip, pilot, own, 1 / 60, () => 0.5);
      const step = pilot.lever - lever;
      if (Math.abs(step) > 0.02) { if (Math.sign(step) === -way) turns++; way = Math.sign(step); }
      lever = pilot.lever;
      ticks++;
    }
    assert.ok(trip.over, id);
    assert.ok(turns < 6 * trip.stops.length, `${id}: kol ${turns} kez sıçrayıp yön değiştirdi`);
  }
});
