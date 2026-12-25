// Araçlarla tramvayların aynı yolu paylaştığı yerler: araç tramvayın gövdesine girmez, rayı kapatan araca yol açılır.
import { claimedPoints, claimedReach } from './traffic.js';
import { roomAhead } from './ahead.js';

const STEP = 2;
const NEAR = 60; // metre; daha uzaktaki tramvay aracı ilgilendirmez
const SPACE = 2.5; // aracın tramvaya bıraktığı boşluk, metre
const BESIDE = Object.freeze({ car: 2.35, bus: 2.5 }); // tramvay ekseninden bundan uzak araç değmeden geçer
const QUEUE = 24; // metre; kuyrukta art arda duran iki aracın ortaları arası en çok bu kadardır
const LEVEL = 2;
const WAITING = 0.5; // m/s
const APART = 45; // metre; yeni araç tramvayın bu kadar yakınında ortaya çıkmaz
export const CAR_WIDTH = 2.1; // rayın eksenine bundan yakın araç yolu kapatır, metre

const sideOf = (car) => (car.isBus ? BESIDE.bus : BESIDE.car);
const isOnStreet = (car) => !car.isGone && Math.abs(car.y) < LEVEL;
export const outline = (car) => [-1, 0, 1].map((k) => ({ x: car.x + car.dx * car.half * k, z: car.z + car.dz * car.half * k }));

// Yoldaki bütün araçların tramvay sürücüsüne engel olabilecek noktaları
export const streetPoints = (cars) => cars.filter(isOnStreet).flatMap(outline);

// Aracın kendi yolu boyunca, önündeki tramvay gövdesine kalan boşluk
export function gapToTrams(car, lane, bodies, reach) {
  if (!isOnStreet(car)) return Infinity;
  const near = bodies.flatMap(({ points }) => points.filter((p) => Math.hypot(p.x - car.x, p.z - car.z) < NEAR));
  if (!near.length) return Infinity;
  const side = sideOf(car);
  const front = car.s + car.half;
  for (let s = front; s <= Math.min(lane.path.length, front + reach); s += STEP) {
    const at = lane.path.at(s);
    if (near.some((p) => Math.hypot(p.x - at.x, p.z - at.z) < side)) return s - front - SPACE;
  }
  return Infinity;
}

// Bir tramvayın kavşaklardan istediği yer
export const claimOf = (path, trip) => ({ points: claimedPoints(path, trip), path, s: trip.motion.s, reach: claimedReach(trip), isWaiting: trip.motion.v < WAITING });

const blocks = (car, { path, s, reach }) => roomAhead(path, s, outline(car), CAR_WIDTH) < reach;
export const isClearOfTrams = (car, bodies) => bodies.every(({ points }) => points.every((p) => Math.hypot(p.x - car.x, p.z - car.z) > APART));

const isStanding = (car) => isOnStreet(car) && !car.wreck && car.v < WAITING;

// Bir aracın hemen önünde bekleyen araçlar: aynı şeritte ya da birleşen şeritte
function queueAhead(car, cars, lanes) {
  const links = lanes[car.li].links ?? [];
  return cars.filter((o) => {
    if (o === car || !isStanding(o)) return false;
    if (o.li === car.li) return o.s > car.s && o.s - car.s < QUEUE;
    return links.some((l) => l.li === o.li && car.s <= l.to && o.s - o.half <= l.otherTo && o.s - l.otherFrom > car.s - l.from && o.s - l.otherFrom - (car.s - l.from) < QUEUE);
  });
}

// Duran tramvayın önünü kapatan araçlar, onların önündeki kuyruk ve bekledikleri kavşaklar: [{ node, li }]
export function blockers(claims, cars, lanes) {
  const waiting = claims.filter((c) => c.isWaiting);
  if (!waiting.length) return [];
  const queue = cars.filter((car) => isStanding(car) && waiting.some((c) => blocks(car, c)));
  for (let i = 0; i < queue.length; i++) queueAhead(queue[i], cars, lanes).forEach((o) => { if (!queue.includes(o)) queue.push(o); });
  return queue.flatMap((car) => {
    const next = lanes[car.li].x.find(([stop]) => stop >= car.s + car.half - 0.8);
    return next ? [{ node: next[2], li: car.li }] : [];
  });
}
