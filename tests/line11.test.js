import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { build, REPLACED } from '../tools/stamp11.mjs';
import { build as buildNormal, isCurrent } from '../tools/stamp.mjs';
import { DRIVABLE, LINES, WHOLE_ROUTES, botKeys } from '../js/sim/lines.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replaceAll('\r', '');
const normal = JSON.parse(read('data/map.json'));
const NORMAL_MAP = '913cd4a090db4e6ba692dc5ab59bcca9bf307311483b7e4b0fb22f1ea422e941';

test('Linie 11 sayfası güncel (node tools/stamp11.mjs)', () => {
  for (const [path, text] of Object.entries(build())) assert.ok(isCurrent(path, text), path);
});

test('Normal haritada ve hat tablosunda Linie 11 yoktur', () => {
  assert.equal(createHash('sha256').update(readFileSync(new URL('../data/map.json', import.meta.url))).digest('hex'), NORMAL_MAP);
  assert.ok(!Object.keys(normal.routes).some((k) => k.startsWith('11')));
  assert.ok(!('11' in LINES) && !DRIVABLE.includes('11') && !WHOLE_ROUTES.some((k) => k.startsWith('11')));
  assert.ok(DRIVABLE.every((line) => !botKeys(line).some((k) => k.startsWith('11'))));
});

test('Normal sayfa Linie 11 için hiçbir dosya yüklemez', () => {
  const page = buildNormal()['play.html'];
  assert.ok(!page.includes('experimental'));
  const sources = readdirSync(new URL('../js', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.js'));
  sources.forEach((f) => assert.ok(!read(`js/${f.replaceAll('\\', '/')}`).includes('experimental'), f));
});

test('Linie 11 sayfası yalnız listedeki modülleri değiştirir', () => {
  const imports = (page) => JSON.parse(page.match(/<script type="importmap">(.*?)<\/script>/s)[1]).imports;
  const [plain, eleven] = [imports(buildNormal()['play.html']), imports(build()['play-11.html'])];
  const changed = Object.keys(plain).filter((k) => plain[k] !== eleven[k]);
  assert.deepEqual(changed.sort(), Object.keys(REPLACED).map((k) => `./${k}`).sort());
  Object.keys(REPLACED).forEach((k) => assert.equal(eleven[`base/${k}`], plain[`./${k}`]));
});
