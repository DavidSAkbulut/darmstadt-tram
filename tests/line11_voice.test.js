import './support/line11.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const { VOICES, nextStop, welcome } = await import('../js/audio.js');
const { LINES, isTerminal, placeOf } = await import('../js/sim/lines.js');
const { asset } = await import('../js/assets.js');
const map = JSON.parse(readFileSync(new URL('../experimental/11/map.json', import.meta.url), 'utf8'));
const pathOf = (clip) => (VOICES.includes(clip) ? `experimental/11/voice/${clip}.mp3` : `sounds/voice/${clip}.mp3`);
const hasClip = ({ clip }) => clip && existsSync(new URL(`../${pathOf(clip)}`, import.meta.url));

test('Linie 11 seferlerinin her durağı ve iki karşılaması kayıtlıdır', () => {
  LINES['11'].ends.map(placeOf).forEach((x) => assert.ok(hasClip(welcome(x, '11')), x));
  for (const key of ['11out', '11back', '11round']) {
    const { stops } = map.routes[key];
    stops.slice(1).forEach((s, i) => assert.ok(hasClip(nextStop(s.name, isTerminal(s.name) || i === stops.length - 2)), `${key} ${s.name}`));
  }
});

test('Pfungstadt son durak olarak anons edilir; kayıt adresleri sürümlüdür', () => {
  assert.equal(nextStop('Pfungstadt Bahnhof', true).clip, 'last_pfungstadt');
  VOICES.forEach((v) => assert.match(asset(pathOf(v)), /\?v=[0-9a-f]{8}$/));
});
