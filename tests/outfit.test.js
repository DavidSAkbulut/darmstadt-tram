import test from 'node:test';
import assert from 'node:assert/strict';
import { LOWS, SCARF, TOPS, lookOf, outfitOf } from '../js/sim/outfit.js';

const seeds = (n) => Array.from({ length: n }, (_, i) => i);
const count = (list) => list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map());

test('Beyaz yazmalı kişi yüzde dörtten seyrek çıkar, ötekiler eşit dağılır', () => {
  const looks = count(seeds(2000).map((i) => lookOf(i)));
  assert.ok(looks.get(SCARF) > 0 && looks.get(SCARF) / 2000 < 0.04);
  seeds(8).filter((i) => i !== SCARF).forEach((i) => assert.ok(looks.get(i) / 2000 > 0.12, `${i}: ${looks.get(i)}`));
});

test('Küçük bir kalabalıkta aynı kişi aynı kıyafetle iki kez görünmez', () => {
  for (let start = 0; start < 500; start += 7) {
    const people = seeds(24).map((i) => { const { top, low } = outfitOf(start + i); return `${lookOf(start + i)} ${top} ${low}`; });
    assert.equal(new Set(people).size, people.length, `${start}`);
  }
});

test('Bütün renkler kullanılır ve aynı numara hep aynı kıyafeti verir', () => {
  const worn = seeds(300).map(outfitOf);
  assert.equal(new Set(worn.map((x) => x.top)).size, TOPS.length);
  assert.equal(new Set(worn.map((x) => x.low)).size, LOWS.length);
  assert.deepEqual(outfitOf(42), outfitOf(42));
});

test('Yalnız izin verilen kişiler seçilir', () => {
  const allowed = [0, 2, 3, 4, 5, 6, 7];
  assert.ok(seeds(500).every((i) => allowed.includes(lookOf(i, allowed))));
});
