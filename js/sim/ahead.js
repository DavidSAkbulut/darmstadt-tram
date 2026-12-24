// Tramvayın önündeki rayda ne kadar boş yer olduğu.
import { claimedReach } from './traffic.js';

const LOOK = 170; // metre
const STEP = 2;
const WIDTH = 2.4; // iki tramvay ekseni bundan yakınsa gövdeler değer; karşı ray en az 2,75 m uzaktadır
export const SPACE = 5; // öndekinin arkasında bırakılan boşluk, metre

const sample = (path, from, to) => {
  const n = Math.max(1, Math.ceil((to - from) / STEP));
  return Array.from({ length: n + 1 }, (_, i) => path.at(from + ((to - from) * i) / n));
};

// Arkadan öne doğru gövde noktaları; sonuncusu tramvayın burnudur
export const bodyPoints = (path, { motion, vehicle }) => sample(path, motion.s - vehicle.length, motion.s);
export const pathPoints = (path, trip) => sample(path, trip.motion.s, Math.min(path.length, trip.motion.s + claimedReach(trip)));

// Burundan, yolun üstündeki ilk noktaya mesafe
export function roomAhead(path, s, points, width = WIDTH) {
  const front = path.at(s);
  const near = points.filter((p) => Math.hypot(p.x - front.x, p.z - front.z) < LOOK + STEP);
  if (!near.length) return Infinity;
  for (let d = 0; d <= LOOK && s + d <= path.length; d += STEP) {
    const at = path.at(s + d);
    const gaps = near.map((p) => {
      const [x, z] = [p.x - at.x, p.z - at.z];
      const along = x * at.dx + z * at.dz;
      return Math.abs(along) <= STEP * 0.55 && Math.abs(x * at.dz - z * at.dx) < width ? d + along : Infinity;
    });
    const gap = Math.min(...gaps);
    if (gap < Infinity) return gap;
  }
  return Infinity;
}

// İkisi de ötekini durma mesafesinde görüyorsa burun buruna kalmışlardır; değmeden de ilerleyemezler
const FACING = SPACE + 1.5;
export const isNoseToNose = (roomA, roomB) => roomA < FACING && roomB < FACING;

// Yol veren tramvay ötekinin geçeceği rayı da boş bırakır; o raya çoktan girdiyse beklemeden çıkar.
export function roomFor(runner, other, mustYield) {
  const { path, trip } = runner;
  const { s } = trip.motion;
  const body = roomAhead(path, s, bodyPoints(other.path, other.trip));
  if (!mustYield) return body;
  const claimed = roomAhead(path, s, pathPoints(other.path, other.trip));
  return claimed > STEP ? Math.min(body, claimed) : body;
}
