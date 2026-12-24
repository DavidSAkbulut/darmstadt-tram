// Tramvayın boyuna hareketi. Saf işlev: yeni durum döndürür, eskisini değiştirmez.
const G = 9.81;
const EFFICIENCY = 0.88;
const ROTATING = 1.08; // dönen kütle payı
const PASSENGER_T = 0.075;
const JERK = 1.3; // m/s³, kumandanın yumuşatması
const JERK_EMERGENCY = 8;

// Tutunma sınırı (m/s²). İstek sınırı aşınca tekerlek kayar ve etkisi düşer; kolu geri almak tutunmayı geri getirir.
export const GRIP = Object.freeze({
  dry: { drive: Infinity, brake: Infinity, emergency: 1 },
  rain: { drive: 0.92, brake: 0.98, emergency: 0.78 },
  snow: { drive: 0.74, brake: 0.82, emergency: 0.64 },
});
const SLIDING = 0.8; // kayan tekerleğin tuttuğu pay

export const initialMotion = (s) => ({ s, v: 0, a: 0, effort: 0, isSlipping: false });

export function resistance(v, curvature) {
  const rolling = 0.045 + 0.0009 * v + 0.00011 * v * v;
  const curve = Math.min(0.08, Math.abs(curvature) * 1.6);
  return rolling + curve;
}

export const massOf = ({ vehicle, passengers }) => vehicle.massT + passengers * PASSENGER_T; // ton

function demand({ vehicle, lever, v, passengers, tractionLocked }) {
  if (lever < 0) return lever * vehicle.brake;
  if (lever === 0 || tractionLocked || v * 3.6 >= vehicle.vmax) return 0;
  const mass = massOf({ vehicle, passengers }) * ROTATING;
  const byPower = (vehicle.powerKw * EFFICIENCY) / (mass * Math.max(v, 1));
  return lever * Math.min(vehicle.accel, byPower);
}

export function targetEffort(controls) {
  const grip = GRIP[controls.surface] ?? GRIP.dry;
  // Gefahrbremse kum ve ray freni kullanır; kaymaz ama ıslak rayda zayıflar
  if (controls.emergency) return { effort: -controls.vehicle.emergency * grip.emergency, isSlipping: false };
  const want = demand(controls);
  const limit = want < 0 ? grip.brake : grip.drive;
  const isSlipping = Math.abs(want) > limit && (want > 0 || controls.v > 0.5);
  return { effort: isSlipping ? Math.sign(want) * limit * SLIDING : want, isSlipping };
}

const approach = (from, to, step) => from + Math.max(-step, Math.min(step, to - from));

export function stepMotion(state, controls, env, dt) {
  const { effort: want, isSlipping } = targetEffort({ ...controls, v: state.v, passengers: env.passengers, surface: env.surface });
  const effort = approach(state.effort, want, (controls.emergency ? JERK_EMERGENCY : JERK) * dt);
  const slope = -G * env.grade;
  const drag = resistance(state.v, env.curvature);
  // Duruş freni: fren kolu geride ya da hız sıfırken çekiş yoksa araç kaymaz.
  if (state.v < 0.02 && effort + slope - drag <= 0) {
    return { ...state, v: 0, a: 0, effort, isSlipping: false };
  }
  const a = effort + slope - drag;
  const v = Math.max(0, state.v + a * dt);
  return { s: state.s + ((state.v + v) / 2) * dt, v, a: (v - state.v) / dt, effort, isSlipping };
}

export const brakingDistance = (v, decel) => (v * v) / (2 * decel);
