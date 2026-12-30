// Bu haritanın kendi yapılarının kapladığı yerler: üretecin oraya diktiği ağaç ve çalılar ayıklanır.
import { RING, SIGN } from './grossmarkt.js';
import { STATIONS } from './tankstelle.js';

const EDGE = 2.5; // metre; ağaç duvara bundan yakın olmaz
const [SIGN_AHEAD, SIGN_WIDE] = [32, 9]; // metre; büyük tabelanın önü açık kalır
const PLANTS = Object.freeze(['trees', 'pines', 'autumn', 'shrubs', 'forest']);

const isInside = (ring, x, z) => ring.reduce((isIn, [ax, az], i) => {
  const [bx, bz] = ring[(i + 1) % ring.length];
  return (az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !isIn : isIn;
}, false);

function toSide([ax, az], [bx, bz], x, z) {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
const covers = (ring, x, z) => isInside(ring, x, z) || ring.some((p, i) => toSide(p, ring[(i + 1) % ring.length], x, z) < EDGE);

const isBeforeSign = (x, z) => {
  const [dx, dz] = [x - SIGN.at[0], z - SIGN.at[1]];
  const ahead = dx * SIGN.n[0] + dz * SIGN.n[1];
  return ahead > 0 && ahead < SIGN_AHEAD && Math.abs(dx * SIGN.n[1] - dz * SIGN.n[0]) < SIGN_WIDE;
};

const RINGS = Object.freeze([RING, ...STATIONS.flatMap(({ roof, walls }) => [roof, walls])]);
export const isTaken = (x, z) => RINGS.some((ring) => covers(ring, x, z)) || isBeforeSign(x, z);

export function withoutPlants(map) {
  const plants = PLANTS.map((k) => [k, map[k].filter(([x, z]) => !isTaken(x, z))]);
  const hedge = map.barriers.hedge.filter(([, line]) => !line.some(([x, z]) => isTaken(x, z)));
  return { ...map, ...Object.fromEntries(plants), barriers: { ...map.barriers, hedge } };
}
