// Onay kutusuyla açılan Sonderfahrt: Pfungstadt kolu makaslardan seçilerek gidilip dönülebilir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './support/line11.js';

const { DRIVABLE, FREE, botKeys, signOf } = await import('../js/sim/lines.js');
const { Path } = await import('../js/sim/path.js');
const { START, buildPlan, choicesAfter } = await import('../js/sim/free.js');
const { free: net } = JSON.parse(readFileSync(new URL('../experimental/11/map.json', import.meta.url)));

// Bir parçadan, adı verilen duraktan geçen ilk parçaya kadar en kısa yol
function way(from, name) {
  const cost = (list) => list.reduce((sum, e) => sum + new Path(net[e].p).length, 0);
  let open = [{ list: [from], length: 0 }]; const seen = new Set();
  while (open.length) {
    const best = open.reduce((a, b) => (b.length < a.length ? b : a)); open = open.filter((x) => x !== best);
    const last = best.list.at(-1);
    if (best.list.length > 1 && net[last].stops.some((x) => x.name === name)) return best.list;
    if (seen.has(last)) continue;
    seen.add(last);
    open = [...open, ...net[last].next.map((e) => { const list = [...best.list, e]; return { list, length: cost(list) }; })];
  }
  return null;
}
const isSteerable = (list) => list.slice(1).every((e, i) => choicesAfter(net, list[i]).some((c) => c.edge === e));

test('Sonderfahrt bu sayfada sürülür, karşıdan Linie 11 de gelir', () => {
  assert.deepEqual([...DRIVABLE], ['11', FREE]);
  assert.ok(botKeys(FREE).includes('11round'));
});

test('Hauptbahnhof’tan Pfungstadt’a, oradan Eberstadt’a ve şehre dönülür', () => {
  const there = way(START.edge, 'Pfungstadt Bahnhof');
  assert.ok(there && isSteerable(there));
  const names = buildPlan(net, there).stops.map((x) => x.name);
  for (const name of ['Katharinenstraße', 'Eberstadt Bahnhof', 'Ostendstraße', 'Bahnübergang']) assert.ok(names.includes(name), `${name}: ${names}`);
  const south = way(there.at(-1), 'Frankenstein');
  assert.ok(south && isSteerable(south), 'Pfungstadt’tan Eberstadt’ın güneyine doğrudan bağlantı');
  const straight = buildPlan(net, south).stops.map((x) => x.name);
  assert.ok(!straight.includes('Von-Ketteler-Straße'), `${straight}`);
  const back = way(south.at(-1), 'Pfungstadt Bahnhof');
  assert.ok(back && !buildPlan(net, back).stops.some((x) => x.name === 'Von-Ketteler-Straße'), 'Eberstadt’tan Pfungstadt’a doğrudan bağlantı');
  assert.ok(isSteerable(way(there.at(-1), 'Hauptbahnhof')));
});

test('Tabelada baştan sona yalnız "Pfungstadt" yazar', () => {
  assert.equal(signOf(0, [], '11out', '11'), 'Pfungstadt');
  assert.equal(signOf(0, [], '11round', '11'), 'Pfungstadt');
  assert.equal(signOf(0, [], '11back', '11'), 'Hauptbahnhof');
  const runner = readFileSync(new URL('../js/runner.js', import.meta.url), 'utf8');
  assert.ok(!runner.includes('terminalOf('), 'ilk yazı da signOf ile seçilir');
});
