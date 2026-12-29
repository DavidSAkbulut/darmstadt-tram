// Tramvayın önündeki rayda ne kadar boş yer olduğu.
import { claimedReach } from './traffic.js';

const LOOK = 170; // metre
const STEP = 2;
const WIDTH = 2.4; // iki tramvay ekseni bundan yakınsa gövdeler değer; karşı ray en az 2,75 m uzaktadır
export const SPACE = 5; // öndekinin arkasında bırakılan boşluk, metre
const BERTH = 2; // metre; yol veren bu kadar daha geride durur, yoksa durduğu yer "raya girdi" sınırına düşer

const sample = (path, from, to) => {
  const n = Math.max(1, Math.ceil((to - from) / STEP));
  return Array.from({ length: n + 1 }, (_, i) => path.at(from + ((to - from) * i) / n));
};

// Kapısı kapanmakta olan tramvay yolunu şimdiden ayırır; yandan gelen, kaygan rayda da durabilsin
// Kalkarken bu yol kısalmaz; kısalırsa bekleyen, yolu bir an boş sanıp ilerler.
const LEAVING = 45; // metre
const reachOf = (trip) => (trip.over || trip.doorsWanted ? claimedReach(trip) : Math.max(LEAVING, claimedReach({ ...trip, doors: 0 })));

// Arkadan öne doğru gövde noktaları; sonuncusu tramvayın burnudur
export const bodyPoints = (path, { motion, vehicle }) => sample(path, motion.s - vehicle.length, motion.s);
export const pathPoints = (path, trip) => sample(path, trip.motion.s, Math.min(path.length, trip.motion.s + reachOf(trip)));

// Burundan, yolun üstündeki ilk noktaya mesafe
export function roomAhead(path, s, points, width = WIDTH, look = LOOK) {
  const front = path.at(s);
  const near = points.filter((p) => Math.hypot(p.x - front.x, p.z - front.z) < look + STEP);
  if (!near.length) return Infinity;
  for (let d = 0; d <= look && s + d <= path.length; d += STEP) {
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

// Kuş uçuşu bu kadar uzaktaki tramvayın ne gövdesi ne de geçeceği yer görüş alanına girer
function isFar(a, b) {
  const [p, q] = [a, b].map(({ path, trip }) => path.at(trip.motion.s));
  return Math.hypot(p.x - q.x, p.z - q.z) > LOOK + STEP + Math.max(b.trip.vehicle.length, reachOf(b.trip));
}

// Yol veren tramvay ötekinin geçeceği rayı da boş bırakır; o raya çoktan girdiyse beklemeden çıkar.
export function roomFor(runner, other, mustYield) {
  const { path, trip } = runner;
  const { s } = trip.motion;
  if (isFar(runner, other)) return Infinity;
  const body = roomAhead(path, s, bodyPoints(other.path, other.trip));
  if (!mustYield) return body;
  const claimed = claimAhead(runner, other);
  return claimed > STEP ? Math.min(body, claimed - BERTH) : body;
}
const claimAhead = ({ path, trip }, other) => roomAhead(path, trip.motion.s, pathPoints(other.path, other.trip));

// Tramvayın burnu ötekinin geçeceği raydadır: geri çekilemez, önce o çıkar
export const isOnWayOf = (runner, other) => !isFar(runner, other) && roomAhead(runner.path, runner.trip.motion.s, pathPoints(other.path, other.trip), WIDTH, STEP) <= STEP;
