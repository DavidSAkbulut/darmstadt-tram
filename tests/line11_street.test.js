import './support/line11.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const { map, paths } = await import('./support/ride.js');
const WIDE = [[-60, 5200, 60, 5700], [-440, 5650, -100, 5960], [-830, 6215, -560, 6300], [-1430, 6360, -1230, 6400]]; // x0, z0, x1, z1: Reuterallee ve Pfungstädter Straße
const UNDER_BRIDGE = [-1155, 6330, -1100, 6360]; // demiryolu köprüsünün altı
const [out, back] = ['11out', '11back'].map((k) => paths[k]);

const isIn = ([x0, z0, x1, z1]) => (p) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;
const along = (path, area, step = 5) => Array.from({ length: Math.floor(path.length / step) }, (_, i) => path.at(i * step)).filter(isIn(area));
/** Çizginin üstünde metrede bir nokta */
const dense = (pts) => pts.slice(1).flatMap(([x, z], i) => { const [a, b] = pts[i]; const n = Math.max(1, Math.round(Math.hypot(x - a, z - b))); return Array.from({ length: n }, (_, k) => [a + ((x - a) * k) / n, b + ((z - b) * k) / n]); });
const lanePoints = map.lanes.flatMap((l) => dense(l.p));
const backPoints = dense(map.routes['11back'].pts);
/** Sağa doğru uzaklık: pozitifse q, p'nin gidiş yönünde sağındadır */
const toRight = (p, [x, z]) => (x - p.x) * -p.dz + (z - p.z) * p.dx;
const beside = (p, points, reach) => points.filter(([x, z]) => Math.abs((x - p.x) * p.dx + (z - p.z) * p.dz) < 1.5 && Math.hypot(x - p.x, z - p.z) < reach).map((q) => toRight(p, q));
const nearest = (list) => list.toSorted((a, b) => Math.abs(a) - Math.abs(b))[0];

test('Reuterallee ve Pfungstädter Straße: raylar iki kenarda, arabalar aradadır', () => {
  WIDE.forEach((area) => {
    const spots = along(out, area);
    assert.ok(spots.length > 5, area.join());
    spots.forEach((p) => {
      const other = nearest(beside(p, backPoints, 16));
      assert.ok(other < -8 && other > -10.5, `${p.x.toFixed()},${p.z.toFixed()} dönüş rayı ${other}`);
      const lanes = beside(p, lanePoints, 12).filter((d) => d < -1 && d > other + 1);
      lanes.forEach((d) => assert.ok(d < -2.3 && d > other + 2.3, `${p.x.toFixed()},${p.z.toFixed()} şerit ${d}`));
    });
  });
});

test('Demiryolu köprüsünün altında tramvay ile arabalar aynı şeritlerden gider', () => {
  [out, back].forEach((path) => {
    const spots = along(path, UNDER_BRIDGE);
    assert.ok(spots.length > 5);
    spots.forEach((p) => assert.ok(Math.abs(nearest(beside(p, lanePoints, 5))) < 0.8, `${p.x.toFixed()},${p.z.toFixed()}`));
  });
});

test('Pfungstadt Bahnhof’ta yan yana iki ray vardır; süpermarket tek katlıdır', () => {
  const [first] = map.routes['11out'].stops.filter((s) => s.name === 'Pfungstadt Bahnhof');
  const [second] = map.routes['11round'].stops.filter((s) => s.name === 'Pfungstadt Bahnhof');
  const [p, q] = [out.at((first.a + first.b) / 2), paths['11round'].at((second.a + second.b) / 2)];
  const apart = Math.abs(toRight(p, [q.x, q.z]));
  assert.ok(apart > 6 && apart < 12, String(apart));
  assert.ok(p.dx * q.dx + p.dz * q.dz > 0.95, 'iki ray koşuttur');
  const market = map.buildings.filter((b) => b.r[0].some(([x, z]) => Math.hypot(x + 2486.3, z - 7325.2) < 12));
  assert.ok(market.length > 0);
  market.forEach((b) => assert.ok(b.h < 6, `yükseklik ${b.h}`));
});
