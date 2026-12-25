import test from 'node:test';
import assert from 'node:assert/strict';
import { Path } from '../js/sim/path.js';
import { clearOf } from '../js/world/clear.js';

test('Eşya raydan uzakta durur, uzaktaki rayı hiç aramaz', () => {
  const isClear = clearOf([new Path([[0, 0], [100, 0]]), new Path([[-50, 40], [-50, 90]])], 2.6);
  assert.equal(isClear(50, 1), false);
  assert.equal(isClear(50, -2.4), false);
  assert.equal(isClear(50, 3), true);
  assert.equal(isClear(-51, 60), false);
  assert.equal(isClear(-90, -90), true);
});
