import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build, isCurrent } from '../tools/stamp.mjs';
import { HISTORIC_IDS, VEHICLE_IDS } from '../js/sim/vehicles.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('dosya sürümleri güncel (node tools/stamp.mjs)', () => {
  for (const [path, text] of Object.entries(build())) assert.ok(isCurrent(path, text), path);
});

test('oyunun her modülü sürümlü adresle yüklenir', () => {
  const { imports } = JSON.parse(read('play.html').match(/<script type="importmap">(.*?)<\/script>/s)[1]);
  assert.match(imports['./js/sim/vehicles.js'], /\?v=\w{8}$/);
  assert.match(read('play.html'), /src="js\/main\.js\?v=\w{8}"/);
});

test('Sonderfahrt yalnız tarihi araçlarla yapılır: 57 ve ST7', () => {
  assert.deepEqual(HISTORIC_IDS, ['W57', 'ST7']);
  assert.ok(HISTORIC_IDS.every((id) => !VEHICLE_IDS.includes(id)));
  const offered = [...read('play.html').matchAll(/name="vehicle" value="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(offered, [...VEHICLE_IDS, ...HISTORIC_IDS]);
});
