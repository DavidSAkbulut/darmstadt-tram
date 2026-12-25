// Tek ray: iki hattın aynı raydan ters yönde geçtiği kesimlere aynı anda yalnız bir yönden girilir.
import { claimedReach } from './traffic.js';

const STEP = 4;
const WIDTH = 2.4;
const FACING = -0.7; // yönlerin çarpımı bundan küçükse karşılıklıdır
const JOIN = 70; // metre; aralarına bir tramvay sığmayan kesimler tek kesim sayılır
const SHORT = 12; // kısa kesişmede yol verme kuralı yeter
const PAD = 12;
const CELL = 8; // metre; karşılaşan noktalar en çok bu kadar uzaktır
const AROUND = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [i, j]));

// path.start: yolun daha gerisi önemsizdir (Sonderfahrt'ın uzayan yolu)
function sampled(path) {
  const from = path.start ?? 0;
  return Array.from({ length: Math.floor((path.length - from) / STEP) + 1 }, (_, i) => { const s = from + i * STEP; return { s, ...path.at(s) }; });
}

function meeting(p, q) {
  const [x, z] = [q.x - p.x, q.z - p.z];
  return Math.abs(x * p.dx + z * p.dz) <= STEP * 0.6 && Math.abs(x * p.dz - z * p.dx) < WIDTH && p.dx * q.dx + p.dz * q.dz < FACING;
}

const joins = (k, s, t) => s - k.a[1] <= JOIN && t <= k.b[1] + JOIN && t >= k.b[0] - JOIN;
const grow = ([lo, hi], v) => [Math.min(lo, v), Math.max(hi, v)];

// Yakın noktalar bir ızgarada aranır; kilometrelerce uzun iki hat yoksa saniyelerce karşılaştırılırdı
function gridOf(points) {
  const cells = Map.groupBy(points, (p) => `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`);
  return ({ x, z }) => AROUND.flatMap(([i, j]) => cells.get(`${Math.floor(x / CELL) + i},${Math.floor(z / CELL) + j}`) ?? []);
}

// [{ a: [baş, son], b: [baş, son] }]: aynı ray parçasının iki güzergâhtaki yeri
export function opposing(pathA, pathB) {
  const near = gridOf(sampled(pathB));
  const found = sampled(pathA).flatMap((p) => near(p).filter((q) => meeting(p, q)).map((q) => [p.s, q.s]).sort((a, b) => a[1] - b[1]));
  const runs = found.reduce((list, [s, t]) => {
    const k = list.findLastIndex((r) => joins(r, s, t));
    return k < 0 ? [...list, { a: [s, s], b: [t, t] }] : list.map((r, i) => (i === k ? { a: grow(r.a, s), b: grow(r.b, t) } : r));
  }, []);
  const pad = ([lo, hi]) => [lo - PAD, hi + PAD];
  return runs.filter((r) => r.a[1] - r.a[0] >= SHORT).map((r) => ({ a: pad(r.a), b: pad(r.b) }));
}

export const isInside = ({ motion: { s }, vehicle }, [lo, hi]) => s > lo && s - vehicle.length < hi;

// Kesimin başına kalan yol. isYielding: öteki de yaklaşıyorsa sıra onundur.
export function blockRoom(trip, other, sections, isYielding) {
  const { s } = trip.motion;
  return sections.reduce((room, { a, b }) => {
    if (s > a[0]) return room;
    const isComing = isYielding && other.motion.s <= b[0] && b[0] - other.motion.s < claimedReach(other);
    return isInside(other, b) || isComing ? Math.min(room, a[0] - s) : room;
  }, Infinity);
}
