import './support/line11.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { Path } = await import('../js/sim/path.js');
const { signOf, turnsOf } = await import('../js/sim/lines.js');
const { linkLanes } = await import('../js/sim/lanes.js');
const { aspectOf, buildNodes, isOverlapping, placeCars, stepCars, stepNode } = await import('../js/sim/traffic.js');
const map = JSON.parse(readFileSync(new URL('../experimental/11/map.json', import.meta.url), 'utf8'));
const path = (key) => new Path(map.routes[key].pts);
const GARDENS = [[102, 5332], [112, 5324], [123, 5319], [135, 5316], [161, 5316]]; // güneydeki bahçelerin önündeki kaldırım
const CENTRE = [173, 5303];
// Bağlantı raylarının üstünden örnek noktalar
const TO_EBERSTADT = [[168.4, 5311], [174.9, 5314], [179.9, 5319.3], [182.7, 5326.1]];
const FROM_EBERSTADT = [[186, 5319.5], [183.3, 5312.3], [178.3, 5306.4], [171.6, 5302.6]];

const edgeAt = (x) => { const i = GARDENS.findIndex(([a], k) => x >= a && x <= GARDENS[k + 1]?.[0]); const [[a, p], [b, q]] = [GARDENS[i], GARDENS[i + 1]]; return p + ((q - p) * (x - a)) / (b - a); };
const nodeId = map.nodes.reduce((best, n, i) => (Math.hypot(n[0] - CENTRE[0], n[1] - CENTRE[1]) < Math.hypot(map.nodes[best][0] - CENTRE[0], map.nodes[best][1] - CENTRE[1]) ? i : best), 0);
const lit = map.lanes.flatMap((l, li) => l.x.filter((x) => x[2] === nodeId).map((x) => ({ li, phase: x[3], stop: x[0] })));

test('Katharinenstraße kavşağında ray güneydeki bahçelere girmez', () => {
  const rails = [...['11out', '11back'].map((k) => map.routes[k].pts), ...map.tracks].flat().filter(([x, z]) => x > 102 && x < 161 && z > 5285 && z < 5340);
  assert.ok(rails.length > 40);
  rails.forEach(([x, z]) => assert.ok(edgeAt(x) - z > 3.5, `${x} ${z}`));
});

const isLaid = ([x, z]) => map.tracks.some((t) => t.some((p, i) => { const q = t[i + 1]; if (!q) return false; const [dx, dz] = [q[0] - p[0], q[1] - p[1]]; const u = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p[0] + dx * u - x, p[1] + dz * u - z) < 0.6; }));

test('Pfungstadt rayının ikisi de Eberstadt yönüne bağlıdır', () => {
  TO_EBERSTADT.forEach((p) => assert.ok(isLaid(p), `güneye giden ${p}`));
  FROM_EBERSTADT.forEach((p) => assert.ok(isLaid(p), `güneyden gelen ${p}`));
});

test('Kavşak ışıklıdır: ana cadde ile dönenlere aynı anda yeşil yanmaz', () => {
  assert.equal(lit.length, 4);
  assert.deepEqual(lit.map((x) => x.phase).sort(), [0, 0, 1, 1]);
  const lanes = map.lanes.map((l) => ({ x: l.x }));
  let node = buildNodes(map.nodes, lanes)[nodeId];
  const seen = new Set();
  for (let t = 0; t < 80; t += 0.1) {
    const [main, turning] = [0, 1].map((phase) => aspectOf(node, phase, true, 0));
    assert.ok(main === 'red' || main === 'ready' || turning === 'red' || turning === 'ready', `${main} ${turning}`);
    seen.add(main === 'green' ? 'main' : turning === 'green' ? 'turning' : '');
    node = stepNode(node, false, 0.1);
  }
  assert.ok(seen.has('main') && seen.has('turning'));
});

test('Arabalar kavşaktan dört yönde de geçer, birbirine girmez', () => {
  const lanes = linkLanes(map.lanes.map((l) => ({ path: new Path(l.p), x: l.x, y: l.y ?? null, isFast: Boolean(l.fast) })));
  let nodes = buildNodes(map.nodes, lanes);
  const mine = lit.map((x) => x.li);
  let cars = placeCars(lanes, 0.42, (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); });
  const passed = new Set();
  for (let i = 0; i < 4800; i++) {
    const before = cars;
    nodes = nodes.map((n) => stepNode(n, false, 0.1));
    cars = stepCars(cars, lanes, nodes, 0.1);
    lit.forEach(({ li, stop }) => { if (cars.some((c, k) => c.li === li && before[k].s < stop + 5 && c.s >= stop + 5)) passed.add(li); });
    if (i < 600 || i % 5) continue;
    const here = cars.filter((c) => !c.isGone && mine.includes(c.li) && Math.hypot(c.x - CENTRE[0], c.z - CENTRE[1]) < 60);
    here.forEach((a, k) => here.slice(k + 1).forEach((b) => assert.ok(!isOverlapping(a, b, -0.3), `${i}: ${[a, b].map((c) => `${c.li} ${c.x.toFixed(1)},${c.z.toFixed(1)}`)}`)));
  }
  assert.deepEqual([...passed].sort(), [...mine].sort());
});

test('Hedef tabelasında yalnız Pfungstadt yazar', () => {
  const [key, route] = ['11out', map.routes['11out']];
  assert.equal(signOf(7000, turnsOf(path(key), route), key, 11), 'Pfungstadt');
  assert.equal(signOf(3000, turnsOf(path('11back'), map.routes['11back']), '11back', 11), 'Hauptbahnhof');
});

const inRing = (ring, x, z) => ring.reduce((inside, [ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; return (az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !inside : inside; }, false);
const isRoad = (x, z) => map.ground.road.some((p) => { const rings = Array.isArray(p[0][0]) ? p : [p]; return inRing(rings[0], x, z) && !rings.slice(1).some((hole) => inRing(hole, x, z)); });

test('Katharinenstraße, yukarı kayan durağın önünden S dönüşüyle ana caddeye çıkar', () => {
  const [a, b, c, d] = [[222.5, 5249.1], [206.5, 5248.6], [208.5, 5231.2], [195, 5229.9]]; // tools/line11_square.py, S_BEND
  const at = (t, i) => (1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i];
  for (let t = 0; t <= 1; t += 0.05) assert.ok(isRoad(at(t, 0), at(t, 1)), `${at(t, 0)} ${at(t, 1)}`);
  assert.ok(!isRoad(203, 5248.5), 'eski uç kalkmamış');
  assert.ok(isRoad(181, 5228.4), 'ana caddeye bağlanmıyor');
});

test('S dönüşünün üstünde ağaç yoktur', () => {
  const near = map.trees.filter(([x, z]) => x > 175 && x < 230 && z > 5222 && z < 5256);
  assert.ok(near.length > 5);
  near.forEach(([x, z]) => assert.ok(!isRoad(x, z), `${x} ${z}`));
});
