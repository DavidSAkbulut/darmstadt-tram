// Kim nasıl görünür: aynı numara hep aynı kişiyi ve aynı kıyafeti verir.
// Beyaz yazmalı kişi (4) ötekilerden çok daha seyrek çıkar.
export const SCARF = 4;
const SHARES = Object.freeze([1, 1, 1, 1, 0.2, 1, 1, 1]);

// Art arda gelen numaralar birbirinden uzak düşsün diye altın oran adımları
const STEP = Object.freeze({ look: 0.6180339887, top: 0.7548776662, low: 0.5698402910 });
const spread = (seed, step) => { const x = 0.5 + seed * step; return x - Math.floor(x); };

export const TOPS = Object.freeze([
  0x26344f, 0x7f8790, 0x23252a, 0xd8cfbd, 0x6e2233, 0x59643a, 0xc79a3a, 0xa4502f,
  0x23636b, 0x8fb0cf, 0x27503a, 0xc58f96, 0xb58c5e, 0xb0302c, 0xd9d8d2, 0x5b4778,
]);
export const LOWS = Object.freeze([0x2b3a55, 0x5d7ba1, 0x222327, 0x4a4d52, 0x9c8a66, 0x4e3a2b, 0x7d8288]);

const pick = (list, x) => list[Math.floor(x * list.length)];

// allowed: o sahnede kullanılabilen kişiler
export function lookOf(seed, allowed = SHARES.map((_, i) => i)) {
  const total = allowed.reduce((sum, i) => sum + SHARES[i], 0);
  let rest = spread(seed, STEP.look) * total;
  return allowed.find((i) => (rest -= SHARES[i]) < 0) ?? allowed[0];
}

export const outfitOf = (seed) => ({ top: pick(TOPS, spread(seed, STEP.top)), low: pick(LOWS, spread(seed, STEP.low)) });
