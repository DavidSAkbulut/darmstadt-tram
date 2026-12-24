// Verilen noktanın peron üstünde olup olmadığını söyler; peron çizgilerinde boşluklar vardır.
const isInside = (x, z, ring) => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[xi, zi], [xj, zj]] = [ring[i], ring[j]];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) odd = !odd;
  }
  return odd;
};

export function deckTest(platforms) {
  const decks = platforms.map((rings) => {
    const [xs, zs] = [rings[0].map((p) => p[0]), rings[0].map((p) => p[1])];
    return { rings, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] };
  });
  return (x, z) => decks.some(({ rings: [outer, ...holes], box: [x0, x1, z0, z1] }) => x >= x0 && x <= x1 && z >= z0 && z <= z1
    && isInside(x, z, outer) && !holes.some((h) => isInside(x, z, h)));
}
