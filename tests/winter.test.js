import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNE, isWinter } from '../site/winter.js';

test('Kar 1 Aralık ile 6 Ocak arasında yağar, 7 Ocak sabahı biter', () => {
  for (const [y, m, d] of [[2026, 11, 1], [2026, 11, 28], [2027, 0, 1], [2027, 0, 6]]) assert.ok(isWinter(new Date(y, m, d, 12)), `${y}-${m + 1}-${d}`);
  for (const [y, m, d] of [[2026, 10, 30], [2027, 0, 7], [2027, 6, 1]]) assert.ok(!isWinter(new Date(y, m, d, 12)), `${y}-${m + 1}-${d}`);
});

test('Melodi sekiz tam ölçüdür', () => {
  assert.equal(TUNE.reduce((sum, [, beats]) => sum + beats, 0), 32);
});
