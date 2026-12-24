import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Path } from '../js/sim/path.js';
import { WHOLE_ROUTES } from '../js/sim/lines.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url)));
const map = read('data/map.json');

test('Ayrılan raylar güzergâha teğet bağlanır, kırık kalmaz', () => {
  const samples = WHOLE_ROUTES.map((k) => new Path(map.routes[k].pts)).flatMap((path) => Array.from({ length: Math.floor(path.length * 2) }, (_, i) => path.at(i / 2)));
  let joints = 0;
  for (const line of map.tracks.slice(1)) {
    for (const [tip, before] of [[line[0], line[1]], [line.at(-1), line.at(-2)]]) {
      const near = samples.reduce((a, p) => (Math.hypot(p.x - tip[0], p.z - tip[1]) < Math.hypot(a.x - tip[0], a.z - tip[1]) ? p : a));
      if (Math.hypot(near.x - tip[0], near.z - tip[1]) > 0.5) continue;
      const [dx, dz] = [tip[0] - before[0], tip[1] - before[1]];
      const sine = Math.abs(dx * near.dz - dz * near.dx) / Math.hypot(dx, dz);
      joints++;
      assert.ok(sine < 0.2, `${tip} ${sine.toFixed(2)}`);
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
