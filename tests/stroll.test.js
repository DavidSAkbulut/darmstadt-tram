import test from 'node:test';
import assert from 'node:assert/strict';
import { strollAt, strollLength } from '../js/sim/stroll.js';

const LINE = [3, 4, 15, 9];

test('yaya sıçramadan yürür, yüzü hep gittiği yöndedir', () => {
  const step = 0.02;
  for (let way = 0; way < strollLength(LINE) * 2; way += step) {
    const [p, q] = [strollAt(LINE, way), strollAt(LINE, way + step)];
    const moved = Math.hypot(q.x - p.x, q.z - p.z);
    assert.ok(Math.abs(moved - step) < step * 0.02, `${way}: ${moved}`);
    assert.ok(((q.x - p.x) * p.dx + (q.z - p.z) * p.dz) / moved > 0.998, `yön ${way}`);
  }
});

test('tur kapanır ve çizgiden bir metreden az uzaklaşır', () => {
  const [a, b] = [strollAt(LINE, 0), strollAt(LINE, strollLength(LINE) - 1e-9)];
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-3);
  const l = Math.hypot(12, 5);
  for (let way = 0; way < strollLength(LINE); way += 0.1) {
    const p = strollAt(LINE, way);
    assert.ok(Math.abs(-(p.x - 3) * 5 / l + (p.z - 4) * 12 / l) < 0.46);
  }
});
