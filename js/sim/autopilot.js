// Karşı yönden gelen tramvaylar ve uçtan uca test için basit sürücü.
import { nextSignal } from './signals.js';
import { STOP_TOLERANCE } from './trip.js';
import { GRIP } from './physics.js';
import { SPACE } from './ahead.js';
import { YIELD_AT, YIELD_SPEED, isInWay } from './cat.js';

const SETTLE = 1.5; // saniye; son binen içeri girsin diye kapı bekler
const EASE = 0.3; // m/s; hedef hız bu kadar aşılınca ek fren tam olur
const allowed = (dist, target, decel) => Math.sqrt(Math.max(0, target * target + 2 * decel * Math.max(0, dist)));

// room: öndeki tramvaya ya da engele kalan mesafe
export function autopilot(trip, room = Infinity) {
  const { motion, vehicle, limits, stops, next } = trip;
  const { s, v } = motion;
  const grip = GRIP[trip.surface] ?? GRIP.dry;
  const decel = Math.min(vehicle.brake * 0.6, grip.brake * 0.72);
  const stop = stops[next];
  const caps = limits.filter((g) => g.to > s - vehicle.length).map((g) => allowed(g.from - s, g.limit / 3.6 - 0.6, decel));
  const isMissed = stop && s > stop.target + STOP_TOLERANCE;
  if (stop && !stop.served && !isMissed) caps.push(allowed(stop.target - s - 0.3, 0, decel));
  const signal = nextSignal(trip.signals, s);
  if (signal && signal.aspect === 'F0') caps.push(allowed(signal.s - s - 3, 0, decel));
  if (room < Infinity) caps.push(allowed(room - SPACE, 0, decel));
  if (isInWay(trip.cat)) caps.push(allowed(trip.cat.s - s - YIELD_AT, YIELD_SPEED - 0.8, decel));
  const goal = Math.min(...caps);
  // Kaygan rayda kol, tekerlek kaymayacak kadar açılır
  const [most, least] = [Math.min(1, (grip.drive * 0.95) / vehicle.accel), Math.max(-1, (-grip.brake * 0.97) / vehicle.brake)];
  // Ek fren birden değil artarak gelir; birden gelirse kol çekişle fren arasında titrer
  const extra = Math.max(0, Math.min(1, (v - goal) / EASE)) * 0.1;
  const lever = Math.max(least, Math.min(most, (goal - v) * 1.1 - extra));
  const atStop = stop && stop.target - s < 2.5 && !isMissed && v < 0.05;
  const boarded = stop?.served && stop.leaving + stop.waiting === 0 && trip.boardTimer > SETTLE;
  const isLast = next === stops.length - 1;
  // Durak yerinden itilen tramvay da yolcusunu tamamlayıp kapısını kapatır
  const isPushed = isMissed && v < 0.05 && trip.doorsWanted;
  const toggle = (atStop || isPushed) && ((!stop.served && !trip.doorsWanted) || (boarded && !isLast && trip.doorsWanted && trip.doors >= 1));
  const isHeld = trip.doors > 0 || trip.doorsWanted || (goal < 0.15 && v < 0.3); // kapı açıkken fren tutar
  return { lever: isHeld ? -0.5 : lever, emergency: false, toggle: Boolean(toggle) };
}
