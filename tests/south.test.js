import test from 'node:test';
import assert from 'node:assert/strict';
import { WHOLE_ROUTES } from '../js/sim/lines.js';
import { lanes, map, paths } from './support/ride.js';

const CELL = 10;
const cellOf = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
const rails = WHOLE_ROUTES.flatMap((k) => { const p = paths[k]; return p ? Array.from({ length: Math.floor(p.length / 2) }, (_, i) => p.at(i * 2)) : []; }); // 11 haritası gibi kimi haritalarda base'in her güzergâhı bulunmaz
const grid = Map.groupBy(rails, (p) => cellOf(p.x, p.z));
const toRail = (x, z) => {
  const near = [-1, 0, 1].flatMap((i) => [-1, 0, 1].flatMap((j) => grid.get(cellOf(x + i * CELL, z + j * CELL)) ?? []));
  return near.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), Infinity);
};
const inside = (ring, x, z) => ring.reduce((is, [x1, z1], i) => { const [x2, z2] = ring[(i + 1) % ring.length]; return (z1 > z) !== (z2 > z) && x < ((x2 - x1) * (z - z1)) / (z2 - z1) + x1 ? !is : is; }, false);

test('Hiçbir ağaç rayın üstünde ya da dibinde durmaz', () => {
  for (const kind of ['trees', 'pines', 'autumn', 'forest']) {
    const close = map[kind].filter(([x, z]) => toRail(x, z) < 4);
    assert.equal(close.length, 0, `${kind}: ${JSON.stringify(close.slice(0, 5))}`);
  }
});

test('Çalı, duvar ve çit tramvayın geçtiği yere girmez', () => {
  assert.equal(map.shrubs.filter(([x, z]) => toRail(x, z) < 2.4).length, 0);
  for (const [kind, list] of Object.entries(map.barriers)) {
    const close = list.flatMap(([, line]) => line).filter(([x, z]) => toRail(x, z) < 1.5);
    assert.equal(close.length, 0, `${kind}: ${JSON.stringify(close.slice(0, 5))}`);
  }
});

test('Elle kurulan yapıların yerinde sıradan bina kütlesi kalmaz', () => {
  const rings = [map.church, ...Object.values(map.stations).flatMap((s) => [s.canopy, s.shop])];
  const middle = (r) => [0, 1].map((k) => r.reduce((sum, p) => sum + p[k], 0) / r.length);
  for (const b of map.buildings) for (const ring of rings) assert.ok(!inside(ring, ...middle(b.r[0])), JSON.stringify(b.r[0][0]));
});

test('Marienhöhe yamacı ray boyunca düzdür, ormanda yükselir', () => {
  const { x, z, cell, cols, h } = map.hill;
  assert.ok(Math.max(...h) > 4 && Math.max(...h) < 9);
  h.forEach((v, i) => { if (v > 0) assert.ok(toRail(x + (i % cols) * cell, z + Math.floor(i / cols) * cell) > 9); });
});

test('Hagenstraße ile Wartehalle arasında araçlar iki yönde de rayın üstünden gider', () => {
  const shares = (dir) => lanes.some(({ path }) => {
    let run = 0;
    for (let s = 0; s < path.length; s += 2) { const p = path.at(s); if (p.z > 5500 && p.z < 5745 && p.dz * dir > 0.8 && toRail(p.x, p.z) < 0.8) run += 2; }
    return run > 40;
  });
  assert.ok(shares(-1), 'kuzeye'); assert.ok(shares(1), 'güneye');
});

test('Modau caddeyi yalnız köprünün altından keser', () => {
  const crossings = rails.filter((p) => inside(map.modau.hole, p.x, p.z));
  assert.ok(crossings.length > 0);
  for (const p of crossings) assert.ok(Math.abs(p.z - 6145) < 9, JSON.stringify(p));
});

test('Karşılaşan iki tramvay sürtünmez: gidiş ve dönüş rayı ayrıktır', () => {
  const path = paths['1round'];
  const points = Array.from({ length: Math.floor(path.length) }, (_, s) => path.at(s)).filter((p) => p.z > 3300 && p.z < 6200);
  const [down, up] = [points.filter((p) => p.dz > 0.6), points.filter((p) => p.dz < -0.6)];
  const rows = Map.groupBy(up, (p) => Math.floor(p.z / 4));
  for (const a of down) {
    const near = [-1, 0, 1].flatMap((k) => rows.get(Math.floor(a.z / 4) + k) ?? []);
    const d = Math.min(...near.map((b) => Math.hypot(a.x - b.x, a.z - b.z)));
    assert.ok(d > 2.7, `${d.toFixed(2)} m @ ${a.x.toFixed(0)},${a.z.toFixed(0)}`);
  }
});
