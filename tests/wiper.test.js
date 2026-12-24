import test from 'node:test';
import assert from 'node:assert/strict';
import { RHYTHM, initialWiper, stepWiper, sweepAt } from '../js/wiper.js';

const DT = 1 / 60;
const run = (state, rhythm, seconds) => { const seen = []; for (let t = 0; t < seconds; t += DT) { state = stepWiper(state, rhythm, DT); seen.push(sweepAt(state, rhythm)); } return { state, seen }; };

test('Silecek açıkken bütün camı düzenli süpürür', () => {
  const { seen } = run(initialWiper(true), RHYTHM.rain, 10);
  assert.ok(Math.max(...seen) > 0.99 && Math.min(...seen) === 0);
  const jumps = seen.slice(1).map((x, i) => Math.abs(x - seen[i]));
  assert.ok(Math.max(...jumps) < 0.05);
});

test('Kapatılan silecek turunu bitirir ve park eder', () => {
  const half = run(initialWiper(true), RHYTHM.snow, 0.6).state;
  const { seen } = run({ ...half, isOn: false }, RHYTHM.snow, 8);
  assert.ok(seen[0] > 0.1);
  assert.ok(seen.slice(-200).every((x) => x === 0));
  assert.equal(sweepAt(initialWiper(false), RHYTHM.dry), 0);
});
