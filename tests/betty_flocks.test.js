import test from 'node:test';
import assert from 'node:assert/strict';
import { FLYING, flockPlan } from '../js/sim/flocks.js';
import { placeCars } from '../js/sim/traffic.js';
import { lanes, map } from './support/ride.js';

test('Şehirde "B Betty" otobüsü vardır, körüklü değildir; öteki otobüsler de kalır', () => {
  const buses = placeCars(lanes, 1, () => 0.5).filter((c) => c.isBus);
  const betty = buses.filter((c) => c.isBetty);
  assert.ok(betty.length >= 3 && betty.every((c) => !c.isLong), `${betty.length}`);
  assert.ok(buses.filter((c) => !c.isBetty && !c.isLong).length > betty.length);
});

test('Güvercinler Luisenplatz’ta hep, öteki duraklarda arada bir bulunur', () => {
  const names = [...new Set(Object.values(map.routes).flatMap((r) => r.stops.map((x) => x.name)))].filter((n) => n !== 'Luisenplatz');
  let seen = 0;
  for (let k = 0; k < 200; k++) {
    const hasFlock = flockPlan();
    assert.ok(hasFlock('Luisenplatz'));
    const first = names.map(hasFlock);
    assert.deepEqual(names.map(hasFlock), first, 'sefer boyunca değişmez');
    seen += first.filter(Boolean).length;
  }
  const share = seen / (200 * names.length);
  assert.ok(share > 0.05 && share < 0.2, `${share}`);
  assert.equal(FLYING[0], 'Luisenplatz');
  FLYING.forEach((name) => assert.ok(name === 'Luisenplatz' || names.includes(name), name));
});
