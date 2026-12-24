// Tramvayın boyuna hareketi. Saf işlev: yeni durum döndürür, eskisini değiştirmez.
const G = 9.81;
const EFFICIENCY = 0.88;
const ROTATING = 1.08; // dönen kütle payı
const PASSENGER_T = 0.075;
const JERK = 1.3; // m/s³, kumandanın yumuşatması
const JERK_EMERGENCY = 8;

export const initialMotion = (s) => ({ s, v: 0, a: 0, effort: 0 });

export function resistance(v, curvature) {
  const rolling = 0.045 + 0.0009 * v + 0.00011 * v * v;
  const curve = Math.min(0.08, Math.abs(curvature) * 1.6);
  return rolling + curve;
}

export function targetEffort({ vehicle, lever, emergency, v, passengers, wet, tractionLocked }) {
  const grip = wet ? 0.78 : 1;
  if (emergency) return -vehicle.emergency * grip;
  if (lever < 0) return lever * vehicle.brake * (wet ? 0.92 : 1);
  if (lever === 0 || tractionLocked || v * 3.6 >= vehicle.vmax) return 0;
  const mass = (vehicle.massT + passengers * PASSENGER_T) * ROTATING;
  const byPower = (vehicle.powerKw * EFFICIENCY) / (mass * Math.max(v, 1));
  return lever * Math.min(vehicle.accel * (wet ? 0.88 : 1), byPower);
}

const approach = (from, to, step) => from + Math.max(-step, Math.min(step, to - from));

export function stepMotion(state, controls, env, dt) {
  const want = targetEffort({ ...controls, v: state.v, passengers: env.passengers, wet: env.wet });
  const effort = approach(state.effort, want, (controls.emergency ? JERK_EMERGENCY : JERK) * dt);
  const slope = -G * env.grade;
  const drag = resistance(state.v, env.curvature);
  // Duruş freni: fren kolu geride ya da hız sıfırken çekiş yoksa araç kaymaz.
  if (state.v < 0.02 && effort + slope - drag <= 0) {
    return { ...state, v: 0, a: 0, effort };
  }
  const a = effort + slope - drag;
  const v = Math.max(0, state.v + a * dt);
  return { s: state.s + ((state.v + v) / 2) * dt, v, a: (v - state.v) / dt, effort };
}

export const brakingDistance = (v, decel) => (v * v) / (2 * decel);
