import test from 'node:test';
import assert from 'node:assert/strict';
import './support/line11.js';

const { map, paths, lanes } = await import('./support/ride.js');
const lines = await import('../js/sim/lines.js');
const { VEHICLES } = await import('../js/sim/vehicles.js');
await import('./south.test.js'); // ağaç, çit ve bina kuralları bu haritada da geçerlidir

const MIDDLE = ['Ostendstraße', 'Bahnübergang'];
const BRANCH = ['Thüringer Straße', 'Walther-Rathenau-Straße', 'Eberstadt Bahnhof', ...MIDDLE, 'Pfungstadt Bahnhof'];
const names = (key) => map.routes[key].stops.map((s) => s.name).filter((n, i, all) => n !== all[i - 1]);

test('Linie 11 Katharinenstraße’ye kadar Linie 1 ile gider, sonra Pfungstadt’a sapar', () => {
  const shared = names('1out').slice(0, names('1out').indexOf('Katharinenstraße') + 1);
  assert.deepEqual(names('11out'), [...shared, ...BRANCH]);
  assert.deepEqual(names('11back').slice(0, BRANCH.length + 1), [...BRANCH.toReversed(), 'Katharinenstraße']);
  assert.equal(names('11back').at(-1), 'Hauptbahnhof');
});

test('Eberstadt Bahnhof ile Pfungstadt Bahnhof arasında iki yönde de tam iki durak vardır', () => {
  const between = (key, from, to) => { const all = names(key); return all.slice(all.indexOf(from) + 1, all.indexOf(to)); };
  assert.deepEqual(between('11out', 'Eberstadt Bahnhof', 'Pfungstadt Bahnhof'), MIDDLE);
  assert.deepEqual(between('11back', 'Pfungstadt Bahnhof', 'Eberstadt Bahnhof'), MIDDLE.toReversed());
});

test('Yeni peronlar sağdadır ve ST15 sığar', () => {
  for (const key of ['11out', '11back']) {
    const stops = map.routes[key].stops.filter((s) => BRANCH.includes(s.name));
    stops.forEach((s) => { assert.equal(s.side, 'R', `${key} ${s.name}`); assert.ok(s.b - s.a >= VEHICLES.ST15.length, `${key} ${s.name} ${s.b - s.a}`); });
  }
});

test('Tur kapalıdır, virajlar 17 metreden dar değildir', () => {
  for (const key of ['11out', '11back', '11round']) {
    const path = paths[key];
    for (let s = 6; s < path.length - 6; s += 1) {
      const [a, c, b] = [path.at(s - 6), path.at(s), path.at(s + 6)]; // üç noktadan geçen çemberin yarıçapı
      const [u, v, w] = [[a, c], [c, b], [a, b]].map(([p, q]) => Math.hypot(p.x - q.x, p.z - q.z));
      const area = Math.abs((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x));
      const radius = (u * v * w) / (2 * area);
      assert.ok(!(radius < 17), `${key} ${s} ${radius.toFixed(1)} m`);
      assert.ok(w > 11, `${key} ${s} kopuk`);
    }
  }
});

test('Pfungstadt halkası gerçek raydır: tramvay uçta yön değiştirmeden döner', () => {
  const path = paths['11round'];
  const [arrive, leave] = map.routes['11round'].stops.filter((s) => s.name === 'Pfungstadt Bahnhof');
  const [p, q] = [path.at(arrive.b), path.at(leave.b)];
  assert.ok(p.dx * q.dx + p.dz * q.dz < -0.8, 'kalkış ters yöne bakar');
  assert.ok(leave.s - arrive.s > 60 && leave.s - arrive.s < 200, String(leave.s - arrive.s));
});

test('Pfungstadt’ta demiryolu geçidi ve tren peronu yoktur; hat tablosu 11’i tanır', () => {
  assert.deepEqual([...lines.DRIVABLE], ['11']);
  assert.ok(lines.isTerminal('Pfungstadt Bahnhof') && lines.isTerminal('Hauptbahnhof'));
  assert.equal(lines.terminalOf('11back', 11), 'Hauptbahnhof');
  assert.equal(lines.botKeys('11')[0], '11round');
  assert.equal(new Set(lines.botKeys('11')).size, 11);
  assert.ok(lines.turnsOf(paths['11round'], map.routes['11round']).length === 2);
  assert.ok(lanes.length > 0);
});
