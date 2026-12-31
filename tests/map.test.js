import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Path } from '../js/sim/path.js';
import { WHOLE_ROUTES } from '../js/sim/lines.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url)));
const map = read('data/map.json');

const [SHARP, KINK] = [0.2, 0.4]; // sefer raylarının makasları yumuşak olmalı; sefer dışı manevra/park/sanayi raylarının (depo avlusu, Merck–Nordbahnhof) makasları daha serttir

test('Ayrılan raylar güzergâha teğet bağlanır, kırık kalmaz', () => {
  // Ayrım, sefer yollarından birine ya da kendinden önce çizilmiş bir raya bağlanabilir
  const sample = (path) => Array.from({ length: Math.floor(path.length * 2) }, (_, i) => path.at(i / 2));
  const onRoute = WHOLE_ROUTES.flatMap((k) => sample(new Path(map.routes[k].pts)));
  const laid = map.tracks.map((line) => sample(new Path(line)));
  let joints = 0;
  for (const [i, line] of map.tracks.entries()) {
    if (!i) continue;
    for (const [tip, before] of [[line[0], line[1]], [line.at(-1), line.at(-2)]]) {
      const near = (pts) => pts.filter((p) => Math.hypot(p.x - tip[0], p.z - tip[1]) <= 0.5);
      const [routed, sidings] = [near(onRoute), near(laid.slice(0, i).flat())];
      if (!routed.length && !sidings.length) continue;
      const [dx, dz] = [tip[0] - before[0], tip[1] - before[1]];
      const sine = Math.min(...[...routed, ...sidings].map((p) => Math.abs(dx * p.dz - dz * p.dx) / Math.hypot(dx, dz)));
      joints++;
      // sefer rayına bağlanan uç teğet olmalı; yalnız başka raya bağlanan sefer dışı makas daha sert olabilir
      assert.ok(sine < (routed.length ? SHARP : KINK), `${tip} ${sine.toFixed(2)}`);
    }
  }
  assert.ok(joints > 20, String(joints));
});

test('ST15 ön kapısı yalnız sürücünündür ve kabin bölmesi onun arkasındadır', () => {
  const { ST15, ...others } = read('models/trams.json');
  assert.deepEqual(ST15.doors.map((d) => Boolean(d.driver)), ST15.doors.map((_, i) => i === 0));
  assert.ok(ST15.cabEnd > ST15.doors[0].y + ST15.doors[0].w / 2);
  assert.ok(Object.values(others).every((t) => t.doors.every((d) => !d.driver)));
});
