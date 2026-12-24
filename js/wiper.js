// Silecek döngüsü. Saf işlevler: gidiş, dönüş, bekleme.
export const RHYTHM = Object.freeze({ rain: { sweep: 0.8, pause: 0.7 }, snow: { sweep: 0.95, pause: 1.9 }, dry: { sweep: 0.8, pause: 1.2 } });

// clock: süren turun saniyesi; before: önceki turun başından bu turun başına geçen süre
export const initialWiper = (isOn = false) => ({ isOn, clock: isOn ? 0 : 60, before: 60 });

export function stepWiper(state, { sweep, pause }, dt) {
  const clock = state.clock + dt;
  if (state.isOn && clock >= 2 * sweep + pause) return { ...state, clock: 0, before: Math.min(60, clock) };
  return { ...state, clock: Math.min(clock, 1e4) };
}

// 0 = park, 1 = uzak uç
export function sweepAt({ clock }, { sweep }) {
  return clock >= 2 * sweep ? 0 : 0.5 - 0.5 * Math.cos((Math.PI * clock) / sweep);
}
