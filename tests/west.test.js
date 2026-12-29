import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Path } from '../js/sim/path.js';
import { zonesFor } from '../js/sim/route.js';

const map = JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url), 'utf8'));
const path = new Path(map.routes['10round'].pts);
const rails = Array.from({ length: Math.floor(path.length / 2) }, (_, i) => path.at(i * 2));
const nearest = (x, z) => Math.min(...rails.map((p) => Math.hypot(p.x - x, p.z - z)));

test('Linie 10 Hauptbahnhof ile Platz Bar-le-Duc arasında durur, öteki üç durağı geçer', () => {
  const names = (key) => map.routes[key].stops.map((s) => s.name).filter((n, i, all) => n !== all[i - 1]);
  assert.deepEqual(names('10out'), ['Hauptbahnhof', 'TZ Rhein Main', 'Flughafenstraße', 'Sankt Stephan', 'Kantstraße', 'Wagenhalle', 'Hans-Karl-Platz/Am Markt', 'Platz Bar-le-Duc']);
  assert.deepEqual(names('10back'), [...names('10out')].reverse());
  for (const key of ['4', '9round']) assert.equal(map.routes[key].stops.filter((s) => s.name === 'Waldfriedhof').length, 2, `${key}: gidiş ve dönüş`);
});

test('Yalnız duraklar arasındaki kendi yatağında hız 60 olur', () => {
  const fastest = Math.max(...zonesFor(map.routes['10round']).map((z) => z.limit));
  assert.equal(fastest, 60);
});

test('Köprülerin altından geçen tramvaya ve tele yer vardır, toprak raya girmez', () => {
  assert.deepEqual(map.grades.map((g) => g.name), ['A 5', 'A 67', 'A 672', 'Auffahrt', 'Eifelring']);
  for (const { name, rows, piers } of map.grades) {
    for (const [x, z, y, rx, rz, half, left, right, isOpen] of rows) {
      const crossing = [-half, 0, half].some((o) => nearest(x + rx * o, z + rz * o) < 2);
      if (crossing) assert.ok((isOpen || y < 0) && Math.abs(y) > 6.4, `${name} ${x},${z}: kot ${y}`);
      if (y > 0 && !isOpen) for (const o of [-half - left, half + right]) assert.ok(nearest(x + rx * o, z + rz * o) > 2, `${name}: şev rayda ${x},${z}`);
    }
    if (rows.some((r) => r[2] > 0)) piers.forEach(([x, z]) => assert.ok(nearest(x, z) > 2.4, `${name}: ayak rayda`));
  }
});

test('Köprülerdeki araçlar rayın düzeyinden geçmez', () => {
  const west = map.lanes.filter((l) => l.y && l.p[0][0] < -1330);
  assert.ok(west.some((l) => l.fast) && west.some((l) => Math.max(...l.y) > 7));
  for (const { p, y } of west) {
    assert.equal(y.length, p.length);
    p.forEach(([x, z], i) => { if (nearest(x, z) < 2) assert.ok(Math.abs(y[i]) > 5, `${x},${z}: ${y[i]}`); });
  }
});

test('Sonderfahrt Griesheim\'deki iki halkaya da girer: salonun çevresine ve son durağa', () => {
  const has = (x, z) => map.free.some((e) => e.p.some((p) => Math.hypot(p[0] - x, p[1] - z) < 4));
  for (const [x, z] of [[-5464.5, 1173.8], [-5877.4, 1293.3], [-6160.3, 1332.2], [-6146.5, 1330.2], [-6232.7, 1322.3]]) assert.ok(has(x, z), `${x},${z}`);
});
