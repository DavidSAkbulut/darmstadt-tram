// Linie 11'in kendi çizdiği yapılar: benzin istasyonları ve köşedeki büyük süpermarket
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const map = JSON.parse(read('experimental/11/map.json'));
// Dosyalar three.js ister; köşeler metinden okunur
const pairs = (text) => [...text.matchAll(/\[(-?[\d.]+), (-?[\d.]+)\]/g)].map((m) => [Number(m[1]), Number(m[2])]);
const market = pairs(read('experimental/11/grossmarkt.js').match(/RING = Object\.freeze\(\[(.*?)\]\);/s)[1]);
const fuel = read('experimental/11/tankstelle.js');
const rings = [market, ...[...fuel.matchAll(/(?:roof|walls): \[(.*?)\],\n/g)].map((m) => pairs(m[1]))];

const toSide = ([ax, az], [bx, bz], [x, z]) => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
const distance = (ring, p) => Math.min(...ring.map((a, i) => toSide(a, ring[(i + 1) % ring.length], p)));

test('Üç benzin istasyonu ve süpermarket raydan uzaktadır', () => {
  assert.equal(rings.length, 7);
  const track = ['11round', '11out', '11back'].flatMap((k) => map.routes[k].pts).filter(([, z]) => z > 5200);
  rings.forEach((ring, i) => { const near = Math.min(...track.map((p) => distance(ring, p))); assert.ok(near > 1.7, `${i}: ${near.toFixed(2)} m`); });
});

test('Aynı yerlerde üretecin yere basan binası yoktur', () => {
  const isInside = (ring, [x, z]) => ring.reduce((isIn, [ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; return (az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !isIn : isIn; }, false);
  const middle = (ring) => [0, 1].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / ring.length);
  const low = map.buildings.filter((b) => !b.m);
  rings.forEach((ring, i) => assert.ok(!low.some((b) => isInside(b.r[0], middle(ring))), `${i}`));
});

test('Yapıların üstünde marka adı yoktur', () => {
  for (const file of ['grossmarkt.js', 'tankstelle.js', 'pfungstadt.js']) assert.ok(!/kaufland|shell|hem\b|aral|lidl|aldi|rewe|edeka/i.test(read(`experimental/11/${file}`)), file);
});
