import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Path } from '../js/sim/path.js';

const map = JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url), 'utf8'));
const { railway } = map;
const isInside = (ring, x, z) => ring.reduce((odd, [ax, az], i) => { const [bx, bz] = ring[(i + 1) % ring.length]; return (az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !odd : odd; }, false);
const dense = (line) => line.slice(1).flatMap((q, i) => Array.from({ length: 20 }, (_, k) => line[i].map((v, n) => v + ((q[n] - v) * k) / 20)));
const [street, north] = railway.decks;

test('Tramvay demiryolunu yalnız köprünün üstünde geçer', () => {
  const path = new Path(map.routes['9round'].pts);
  let over = 0;
  for (let s = 0; s < path.length; s += 1) {
    const { x, z } = path.at(s);
    if (!isInside(railway.hole, x, z)) continue;
    over += 1; assert.ok(isInside(street.r, x, z), `${x},${z}`);
  }
  assert.ok(over > 80, `${over}`); // gidiş ve dönüş
});

test('Raylar iki köprünün altından, tele yer bırakarak geçer', () => {
  for (const { r, name } of [street, north]) {
    const under = railway.rails.flatMap(dense).filter(([x, , z]) => isInside(r, x, z) && isInside(railway.hole, x, z));
    assert.ok(under.length > 5, name);
    under.forEach(([x, y, z]) => assert.ok(y < -6, `${name} ${x},${z}: ${y}`));
  }
});

test('Köprü ayakları ve direkler rayın üstünde durmaz', () => {
  const line = railway.rails.map((l) => l.map(([x, , z]) => [x, z]));
  const gap = (x, z) => Math.min(...line.flatMap((l) => l.slice(1).map((q, i) => {
    const p = l[i]; const [dx, dz] = [q[0] - p[0], q[1] - p[1]]; const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t);
  })));
  railway.decks.forEach(({ piers, name }) => { assert.ok(piers.length > 3, name); piers.forEach(([x, z]) => assert.ok(gap(x, z) > 1.8, `${name} ${x},${z}`)); });
  railway.masts.forEach(([x, , z]) => assert.ok(gap(x, z) > 1.8, `${x},${z}`));
});

test('Çukurun üstünde ağaç, lamba ve zemin yoktur', () => {
  const isOpen = ([x, z]) => isInside(railway.hole, x, z) && !railway.decks.some((d) => isInside(d.r, x, z));
  for (const k of ['trees', 'pines', 'lamps', 'poles']) assert.deepEqual(map[k].filter(isOpen), [], k);
  const mid = (ring) => [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
  for (const [k, list] of Object.entries(map.ground)) list.filter((r) => r[0].length === 4).forEach((r) => assert.ok(!isOpen(mid(r[0])), `${k} ${mid(r[0])}`));
});

test('Peron çatıları sokağın altında kalır, gar köprüsü üstünden geçer', () => {
  const [cx, cz] = [(b) => b.r[0].reduce((s, p) => s + p[0], 0) / b.r[0].length, (b) => b.r[0].reduce((s, p) => s + p[1], 0) / b.r[0].length];
  const roofs = map.buildings.filter((b) => b.t === 'roof' && isInside(railway.hole, cx(b), cz(b)));
  assert.ok(roofs.length >= 8); roofs.forEach((b) => assert.ok(b.h < 0 && b.m > -4, `${b.h}`));
  assert.ok(map.buildings.some((b) => b.t === 'train_station' && b.m < 0 && b.h > 10));
});
