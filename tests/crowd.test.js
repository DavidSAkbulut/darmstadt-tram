import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyCrowd, stepCrowd } from '../js/sim/crowd.js';

const seeded = () => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
const STOP = { target: 100, from: 60, to: 102, waiting: 6, leaving: 0, served: false };
const DOORS = [98, 92, 86, 80];
const run = (crowd, patch, seconds, random, index = 1) => {
  let c = crowd;
  for (let i = 0; i < seconds * 30; i++) c = stepCrowd(c, { index, stop: { ...STOP, ...patch }, doors: DOORS, isOpen: patch.served ?? false, dt: 1 / 30 }, random);
  return c;
};
const modes = (c, m) => c.people.filter((p) => p.mode === m).length;

test('Tramvay gelmeden herkes peronda bekler', () => {
  const c = run(emptyCrowd(), {}, 2, seeded());
  assert.equal(modes(c, 'wait'), 6);
  assert.ok(c.people.every((p) => p.off > 1.6 && p.along >= STOP.from && p.along <= STOP.to && !p.moving));
});

test('Kapı açılınca bekleyenler kapıların yanında sıraya girer, kapı ağzı boş kalır', () => {
  const r = seeded();
  const c = run(run(emptyCrowd(), {}, 0.1, r), { served: true }, 20, r);
  assert.equal(modes(c, 'queue'), 6);
  for (const p of c.people) assert.ok(DOORS.some((d) => Math.abs(d - p.along) < 1.3) && DOORS.every((d) => Math.abs(d - p.along) > 0.6), JSON.stringify(p));
});

test('Sayaç her azaldığında bir kişi biner ve içeride kaybolur', () => {
  const r = seeded();
  const ready = run(run(emptyCrowd(), {}, 0.1, r), { served: true }, 15, r);
  const boarding = run(ready, { served: true, waiting: 5 }, 0.1, r);
  assert.equal(modes(boarding, 'board'), 1);
  assert.equal(run(boarding, { served: true, waiting: 5 }, 6, r).people.length, 5);
});

test('Araç dolunca kalanlar peronda kalır', () => {
  const r = seeded();
  const ready = run(run(emptyCrowd(), {}, 0.1, r), { served: true }, 15, r);
  assert.equal(modes(run(ready, { served: true, waiting: 0 }, 5, r), 'queue'), 6);
});

test('İnenler kapıdan çıkar, perondan ayrılmadan uzaklaşır ve sahneden çıkar', () => {
  const r = seeded();
  let c = run(emptyCrowd(), { waiting: 0 }, 0.1, r);
  c = run(c, { served: true, waiting: 0, leaving: 3 }, 0.1, r);
  c = run(c, { served: true, waiting: 0, leaving: 2 }, 1 / 30, r);
  assert.equal(modes(c, 'leave'), 1);
  assert.ok(c.people[0].off < 0.7);
  const later = run(c, { served: true, waiting: 0, leaving: 2 }, 4, r);
  assert.ok(later.people[0].off > 2.2 && later.people[0].along >= STOP.from && later.people[0].along <= STOP.to);
  assert.equal(run(later, { served: true, waiting: 0, leaving: 2 }, 40, r).people.length, 0);
});

test('Sonraki durağa geçilince binemeyenler peronda kalır, tramvay uzaklaşınca silinir', () => {
  const r = seeded();
  let c = run(emptyCrowd(), { waiting: 2, leaving: 1 }, 0.1, r);
  c = run(c, { served: true, waiting: 2, leaving: 1 }, 0.1, r);
  c = run(c, { served: true, waiting: 2, leaving: 0 }, 1, r);
  const next = run(c, { waiting: 4 }, 1 / 30, r, 2);
  assert.equal(modes(next, 'wait'), 4); assert.equal(modes(next, 'leave'), 1); assert.equal(modes(next, 'queue'), 0);
  assert.equal(modes(next, 'stay'), 2);
  const gone = stepCrowd(next, { index: 2, stop: { ...STOP, waiting: 4 }, doors: DOORS, front: 400, isOpen: false, dt: 1 / 30 }, r);
  assert.equal(modes(gone, 'stay'), 0);
});

test('Perona sığmayan kapıları kimse kullanmaz (44 m araç, 26 m peron)', () => {
  const r = seeded();
  const stop = { target: 100, from: 76, to: 101.6, waiting: 8, leaving: 0, served: false };
  const doors = [2.3, 7.4, 14.4, 22, 28.9, 36.7, 41.75].map((d) => 100 - d);
  const go = (c, patch, n) => { let x = c; for (let i = 0; i < n; i++) x = stepCrowd(x, { index: 1, stop: { ...stop, ...patch }, doors, isOpen: true, dt: 1 / 30 }, r); return x; };
  const c = go(go(go(emptyCrowd(), {}, 1), { served: true, leaving: 9 }, 300), { served: true, leaving: 0 }, 1);
  assert.equal(modes(c, 'leave'), 9);
  assert.ok(c.people.every((p) => p.along > stop.from - 1), JSON.stringify(c.people.map((p) => p.along)));
});
