import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ShapeUtils, Vector2 } from '../vendor/three/three.module.js';

const map = JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url)));
const SLACK = 1; // metrekare; çizilen alan çokgenin alanından en çok bu kadar sapabilir

const area = (ring) => Math.abs(ring.reduce((sum, [x, z], i) => { const [a, b] = ring[(i + 1) % ring.length]; return sum + x * b - a * z; }, 0)) / 2;
const vectors = (ring) => ring.map(([x, z]) => new Vector2(x, z));

// Üçgenleyici bir deliği doldurursa iki zemin aynı yükseklikte üst üste gelir ve titrer
test('Zemin parçaları kendi sınırını aşmadan çizilir', () => {
  const wrong = Object.entries(map.ground).flatMap(([kind, list]) => list.flatMap((rings) => {
    const [outer, ...holes] = rings; const points = rings.flat();
    const wanted = area(outer) - holes.reduce((sum, hole) => sum + area(hole), 0);
    const drawn = ShapeUtils.triangulateShape(vectors(outer), holes.map(vectors)).reduce((sum, face) => sum + area(face.map((i) => points[i])), 0);
    return Math.abs(drawn - wanted) > SLACK ? [`${kind} ${outer[0]}: ${wanted.toFixed(0)} yerine ${drawn.toFixed(0)} m²`] : [];
  }));
  assert.deepEqual(wrong, []);
});
