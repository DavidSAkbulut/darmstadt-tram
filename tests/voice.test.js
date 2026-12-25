import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { nextStop, welcome } from '../js/audio.js';
import { DRIVABLE, FREE, LINES, isTerminal, placeOf } from '../js/sim/lines.js';

const map = JSON.parse(readFileSync(new URL('../data/map.json', import.meta.url), 'utf8'));
const hasClip = ({ clip }) => existsSync(new URL(`../sounds/voice/${clip}.mp3`, import.meta.url));

test('Her seferin her durağı için bir anons kaydı var', () => {
  DRIVABLE.filter((line) => line !== FREE).forEach((line) => LINES[line].ends.map(placeOf).forEach((x) => assert.ok(hasClip(welcome(x, line)), `${line} ${x}`)));
  for (const { stops } of Object.values(map.routes).filter((r) => DRIVABLE.includes(String(r.line)))) {
    // Hauptbahnhof ve Frankenstein her zaman son duraktır; dönüş halkasının sonunda anons yoktur.
    stops.slice(1).forEach((s, i) => assert.ok(hasClip(nextStop(s.name, isTerminal(s.name) || i === stops.length - 2)), `${s.name} ${i}`));
  }
});

test('Sonderfahrt duraklarının da anonsu vardır ve hiçbiri Endstation değildir', () => {
  map.free.flatMap((e) => e.stops).forEach(({ name }) => assert.ok(hasClip(nextStop(name, false)), name));
});

test('Schloss yalnız sefer orada bitiyorsa Endstation olarak anons edilir', () => {
  assert.equal(nextStop('Schloss', false).clip, 'next_schloss');
  assert.match(nextStop('Schloss', true).text, /Endstation/);
});
