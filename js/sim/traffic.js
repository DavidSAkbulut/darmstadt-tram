// Araç trafiğinin kuralları: kavşak ışıkları ve şerit takibi. Durum değişmezdir, çizim js/world/traffic.js'tedir.
import { stepWreck } from './collision.js';
import { heightAt } from './lanes.js';
import { gapToTrams, isClearOfTrams } from './yielding.js';

const GREEN = 13;
const AMBER = 3;
const CLEAR = 2.5;
const PHASE = GREEN + AMBER + CLEAR;
const RELEASE = 1.4; // tramvay geçtikten sonra kırmızı-sarı
export const HALF = Object.freeze({ car: 2.4, bus: 6.1, long: 9.1 }); // aracın yarı boyu, metre
const LONG_EVERY = 3; // otobüs hatlarının üçte birinde körüklü otobüs gider
const BETTY = Object.freeze({ every: 6, at: 3 }); // bu sıradaki şeritlerin otobüsü "B Betty"dir
const BUS_LANE = 300; // otobüs yalnız bu kadar uzun şeritlerde gider, metre
const MOTORWAY = 24; // m/s
const BRAKE = 2.6;
const HARD = 3.4; // sarıda durulabilecek en sert fren
const LOOK = 60;
const MERGE = 32; // birleşmeden bu kadar önce sıra belirlenir, metre
const SPACE = 1.6; // duran araçlar arası boşluk, metre
const WRECK_SIDE = 2.6; // metre
const FORK = 3; // yol ayrımında duran aracın arkası bu kadar açılmadan yol boş sayılmaz, metre
const CROSSING = 9; // tramvay bu kadar yaklaşacaksa kavşak kapanır, metre

// Tramvayın gövdesi ve birazdan geçeceği yer; kavşaklar bu noktalara göre kapanır.
export const claimedReach = ({ over, doors, doorsWanted, motion: { v } }) => (over ? 0 : doors > 0 || doorsWanted ? 8 : v < 0.5 ? 45 : 28 + v * 8);

export function claimedPoints(path, trip) {
  const { s } = trip.motion;
  const ahead = claimedReach(trip);
  const from = Math.max(0, s - trip.vehicle.length);
  const to = Math.min(path.length, s + ahead);
  const n = Math.max(1, Math.ceil((to - from) / 6));
  return Array.from({ length: n + 1 }, (_, i) => { const { x, z } = path.at(from + ((to - from) * i) / n); return { x, z }; });
}

// Kavşağın rayını saran kutu; uzaktaki tramvay için tek tek noktalara bakılmaz
const boxOf = (track, reach) => [0, 1].flatMap((k) => [Math.min(...track.map((p) => p[k])) - reach, Math.max(...track.map((p) => p[k])) + reach]);
const isInside = ([x0, x1, z0, z1], { x, z }) => x > x0 && x < x1 && z > z0 && z < z1;

// Şerit durağı: [durma çizgisi, çıkış, kavşak, faz, raydan geçer mi]
export function buildNodes(points, lanes) {
  return points.map(([x, z, track, reach = CROSSING], k) => { // reach: yandaki rayın tramvayı kapatmasın diye dar tutulan geçit
    const phases = new Set(lanes.flatMap((l) => l.x.filter((s) => s[2] === k).map((s) => s[3])));
    return { x, z, track: track ?? [[x, z]], reach, box: boxOf(track ?? [[x, z]], reach), hasBoth: phases.size > 1, clock: (k * 7.3) % (2 * PHASE), hold: 0, release: 0, freed: {} };
  });
}

// Tramvay kavşağın kapladığı raya yaklaşıyor mu
export const isDemanded = (node, claimed) => claimed.some((p) => isInside(node.box, p) && node.track.some(([x, z]) => Math.abs(p.x - x) < node.reach && Math.abs(p.z - z) < node.reach));

// Tramvay yaklaşınca raydan geçen şeritler sarı üzerinden kırmızıya döner; geçince yeniden açılır.
// queued: tramvayın önünde, rayın üstünde kalmış araçların şeritleri; yol açılsın diye onlara yeşil yanar.
export function stepNode(node, isWanted, dt, queued = []) {
  const hold = isWanted ? node.hold + dt : 0;
  const release = isWanted ? RELEASE : Math.max(0, node.release - dt);
  const isTurning = isWanted && hold < AMBER;
  return { ...node, hold, release, freed: isWanted ? stepFreed(node.freed, queued, dt) : {}, clock: isTurning ? node.clock : (node.clock + dt) % (2 * PHASE) };
}

// { şerit: { since, left } }: since kırmızı-sarıyı, left araç geçtikten sonraki sarıyı sayar
function stepFreed(freed, queued, dt) {
  const kept = Object.entries(freed).filter(([li, f]) => !queued.includes(Number(li)) && f.left > dt).map(([li, f]) => [li, { ...f, left: f.left - dt }]);
  return Object.fromEntries([...kept, ...queued.map((li) => [li, { since: (freed[li]?.since ?? 0) + dt, left: AMBER }])]);
}

function freedAspect({ since, left }, base) {
  if (since < 1) return 'ready';
  return left < AMBER && base === 'green' ? 'amber' : base;
}

function cycle(node, phase) {
  if (!node.hasBoth) return 'green';
  const t = (node.clock - phase * PHASE + 2 * PHASE) % (2 * PHASE);
  if (t < GREEN) return 'green';
  if (t < GREEN + AMBER) return 'amber';
  return t > 2 * PHASE - 1 ? 'ready' : 'red';
}

export function aspectOf(node, phase, crossesTrack, li) {
  const base = cycle(node, phase);
  if (!crossesTrack || (node.hold <= 0 && node.release <= 0)) return base;
  if (node.hold <= 0) return base === 'green' ? 'ready' : base;
  if (node.freed[li]) return freedAspect(node.freed[li], base);
  return node.hold < AMBER && base !== 'red' && base !== 'ready' ? 'amber' : 'red';
}

// Birleşme noktasına daha yakın olan önce geçer; ortak parçada herkes öndekini izler.
function gapOnLinks(car, index, byLane, links) {
  let gap = Infinity;
  for (const link of links) {
    const mine = car.s - link.from;
    if (mine < -MERGE || car.s > link.to) continue;
    for (const { car: o, at: j } of byLane.get(link.li) ?? []) {
      if (o.isGone || o.s - o.half > link.otherTo + FORK) continue;
      const theirs = o.s - link.otherFrom;
      const isWaiting = theirs < -o.half && o.v < 0.5; // öteki kolda kırmızıda duran araç beklenmez
      if (theirs < -MERGE || isWaiting || theirs < mine || (theirs === mine && index < j)) continue;
      gap = Math.min(gap, theirs - mine - car.half - o.half - SPACE);
    }
  }
  return gap;
}

function leadOf(car, index, byLane) {
  let lead = null;
  for (const { car: o, at: j } of byLane.get(car.li)) {
    if (j !== index && !o.isGone && o.s > car.s && (!lead || o.s < lead.s)) lead = o;
  }
  return lead;
}

// Yola savrulmuş araç, hangi şeritten gelmiş olursa olsun arkasındakini durdurur
function gapToWrecks(car, wrecks) {
  return wrecks.reduce((gap, o) => {
    const [x, z] = [o.x - car.x, o.z - car.z];
    const along = x * car.dx + z * car.dz;
    if (o === car || along <= 0 || along > LOOK || Math.abs(o.y - car.y) > 2 || Math.abs(x * car.dz - z * car.dx) > WRECK_SIDE) return gap;
    return Math.min(gap, along - car.half - o.half - SPACE);
  }, Infinity);
}

// Öndeki engele kalan boşluk: aynı şeritteki ve birleşen şeritteki araç, kırmızı ışık, dolu kavşak
function gapAhead(car, index, byLane, lane, nodes, wreckGap, tramGap) {
  const front = car.s + car.half;
  const lead = leadOf(car, index, byLane);
  const gap = Math.min(wreckGap, tramGap, gapOnLinks(car, index, byLane, lane.links ?? []), lead ? lead.s - car.s - car.half - lead.half - SPACE : Infinity);
  for (const [stop, exit, k, phase, crosses] of lane.x) {
    if (stop < front - 0.8) continue;
    if (stop - front > LOOK) break;
    const aspect = aspectOf(nodes[k], phase, crosses === 1, car.li);
    const canStop = stop - front > (car.v * car.v) / (2 * HARD);
    const isWreckBehind = front + wreckGap + SPACE > stop && front + wreckGap < exit + 2 * car.half + 1;
    const isBlocked = isWreckBehind || lead && lead.v < 1.5 && lead.s > stop && lead.s - lead.half < exit + 2 * car.half + 1;
    if (aspect === 'red' || aspect === 'ready' || (aspect === 'amber' && canStop) || isBlocked) return Math.min(gap, stop - front);
  }
  return gap;
}

// Otobüsün burnu da arkası da şerittedir; dönerken arkası yandaki raya sarkmaz
function poseOf({ s, half, isBus }, { path }) {
  if (!isBus) return path.at(s);
  const [rear, front] = [path.at(Math.max(0, s - half)), path.at(Math.min(path.length, s + half))];
  const [x, z] = [front.x - rear.x, front.z - rear.z];
  const size = Math.hypot(x, z) || 1;
  return { x: (front.x + rear.x) / 2, z: (front.z + rear.z) / 2, dx: x / size, dz: z / size };
}
const locate = (car, lane) => { const { x, z, dx, dz } = poseOf(car, lane); return { ...car, x, z, dx, dz, y: heightAt(lane, car.s) }; };

// İki aracın iç içe geçip geçmediği; pay, aralarında istenen boşluktur
export function isOverlapping(a, b, margin = 0) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  if (a.dx * b.dx + a.dz * b.dz < 0.6 || Math.abs(b.y - a.y) > 2) return false;
  return Math.abs(dx * a.dx + dz * a.dz) < a.half + b.half + margin && Math.abs(dx * a.dz - dz * a.dx) < 1.5;
}

// Şeridin başında ilk çizgiye kadar az yer varsa orada tek araç bekler; ikincisi rayın yanında kalırdı.
const TIGHT = 45; // metre
const roomAtStart = (lane) => { const first = lane.x[0]?.[0] ?? Infinity; return first < TIGHT ? first : 0; };

export function placeCars(lanes, density, random) {
  const all = lanes.flatMap((lane, li) => {
    const n = Math.max(1, Math.round((lane.path.length / 75) * density));
    const hasBus = lane.path.length > BUS_LANE && !lane.isFast;
    const isLong = li % LONG_EVERY === 2; // körüklü otobüs
    return Array.from({ length: n }, (_, i) => locate({ li, isBus: hasBus && i === 0, isLong: hasBus && i === 0 && isLong, isBetty: hasBus && i === 0 && li % BETTY.every === BETTY.at, half: hasBus && i === 0 ? (isLong ? HALF.long : HALF.bus) : HALF.car, s: ((i + random(li * 9 + i) * 0.6) / n) * lane.path.length, v: 8, top: (lane.isFast ? MOTORWAY : 10.5) + random(li + i * 5) * 3, isGone: false }, lane));
  });
  // Ortak başlayan şeritlerde üst üste düşen araç elenir
  return all.filter((c) => c.s >= roomAtStart(lanes[c.li])).reduce((kept, car) => (kept.some((o) => isOverlapping(o, car, 2)) ? kept : [...kept, car]), []);
}

// trams: tramvay gövdeleri [{points}]
export function stepCars(cars, lanes, nodes, dt, trams = []) {
  const wrecks = cars.filter((c) => c.wreck);
  const byLane = Map.groupBy(cars.map((car, at) => ({ car, at })), (x) => x.car.li);
  return cars.map((car, i) => {
    if (car.wreck) return stepWreck(car, dt);
    const lane = lanes[car.li];
    // Yolun sonuna varan araç, şeridin başı boşalınca yeniden yola çıkar.
    if (car.isGone) {
      const fresh = locate({ ...car, s: 0, v: 8, isGone: false }, lane);
      const isFree = isClearOfTrams(fresh, trams) && !cars.some((o) => !o.isGone && (o.wreck ? Math.hypot(o.x - fresh.x, o.z - fresh.z) < 16 : isOverlapping(o, fresh, Math.max(11, roomAtStart(lane)))));
      return isFree && !cars.some((o, j) => j < i && o.isGone) ? fresh : car;
    }
    const gap = gapAhead(car, i, byLane, lane, nodes, gapToWrecks(car, wrecks), gapToTrams(car, lane, trams, LOOK));
    const goal = Math.min(car.top, Math.sqrt(Math.max(0, 2 * BRAKE * (gap - 0.4))));
    const v = Math.max(0, car.v + Math.max(-6 * dt, Math.min(1.8 * dt, goal - car.v)));
    const s = car.s + v * dt;
    // Burun yolun sonunu aşmaz; şerit rayın hemen önünde bitebilir
    return s + car.half >= lane.path.length ? { ...car, s: lane.path.length, v: 0, isGone: true } : locate({ ...car, s, v }, lane);
  });
}
