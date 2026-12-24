// Çarpışma: momentum korunur, gövdeler az seker. Hız m/s, kütle ton.
const BOUNCE = 0.12;
const TRAM_HALF = 1.15;
const REACH = 56; // metre; en uzun tramvay (44 m) ile yarım otobüs, daha uzaktaki araç denenmez
const CAR = Object.freeze({ mass: 1.4, half: 0.95 });
const BUS = Object.freeze({ mass: 18, half: 1.25 });
const TOUCH = 1e-4; // metre; bundan az girişim yuvarlama artığıdır
const FRICTION = 5.5; // kayan lastiğin yavaşlatması, m/s²
const SPIN_FRICTION = 3; // rad/s²
const CLEAR_AFTER = 14; // saniye; duran kazalı araç bundan sonra yoldan kaldırılır
const LEVEL = 2;

const kindOf = (car) => (car.isBus ? BUS : CAR);

// a, b'ye çarpar; c: iki gidiş yönü arasındaki açının kosinüsü. Tramvay yalnız kendi rayında hızlanıp yavaşlar.
export function collideTrams(a, b, c) {
  const closing = a.v - c * b.v;
  if (closing <= 0) return { a: a.v, b: b.v, closing: 0 };
  const impulse = ((1 + BOUNCE) * closing) / (1 / a.mass + (c * c) / b.mass);
  return { a: Math.max(0, a.v - impulse / a.mass), b: Math.max(0, b.v + (c * impulse) / b.mass), closing };
}

// Tramvay gövdesinin araca en çok giren noktası
function contactOf(car, { points }) {
  const { half } = kindOf(car);
  let best = null;
  points.forEach((p, i) => {
    const [x, z] = [p.x - car.x, p.z - car.z];
    const along = Math.max(-car.half, Math.min(car.half, x * car.dx + z * car.dz));
    const side = Math.max(-half, Math.min(half, z * car.dx - x * car.dz));
    const r = [along * car.dx - side * car.dz, along * car.dz + side * car.dx];
    const depth = TRAM_HALF - Math.hypot(x - r[0], z - r[1]);
    if (depth > TOUCH && (!best || depth > best.depth)) best = { depth, r, p, isNose: i === points.length - 1 };
  });
  return best;
}

function normalOf(car, { p, isNose }) {
  const [x, z] = [car.x - p.x, car.z - p.z];
  if (isNose && x * p.dx + z * p.dz > 0) return [p.dx, p.dz];
  const side = z * p.dx - x * p.dz >= 0 ? 1 : -1;
  return [-p.dz * side, p.dx * side];
}

const motionOf = (car) => car.wreck ?? { vx: car.dx * car.v, vz: car.dz * car.v, spin: 0, rest: 0 };

// Tek vuruş: araç savrulup döner, tramvay kütlesi kadar yavaşlar
function strike(car, tram) {
  const contact = contactOf(car, tram);
  if (!contact) return null;
  const { r: [rx, rz], p, depth } = contact;
  const [nx, nz] = normalOf(car, contact);
  const { mass, half } = kindOf(car);
  const { vx, vz, spin } = motionOf(car);
  const inertia = (mass * (4 * car.half ** 2 + 4 * half ** 2)) / 12;
  const arm = rx * nz - rz * nx;
  const push = p.dx * nx + p.dz * nz;
  const closing = tram.v * push - ((vx - spin * rz) * nx + (vz + spin * rx) * nz);
  const impulse = closing > 0 ? ((1 + BOUNCE) * closing) / (1 / mass + (arm * arm) / inertia + (push * push) / tram.mass) : 0;
  const rest = impulse > 0 ? 0 : (car.wreck?.rest ?? 0);
  const wreck = { vx: vx + (impulse / mass) * nx, vz: vz + (impulse / mass) * nz, spin: spin + (arm * impulse) / inertia, rest };
  return { car: { ...car, x: car.x + nx * depth, z: car.z + nz * depth, v: Math.hypot(wreck.vx, wreck.vz), wreck }, slow: (impulse * push) / tram.mass, closing: Math.max(0, closing), isFault: tram.v * push > closing / 2 }; // kusur, hızın çoğunu getirendedir
}

// trams: [{points, v, mass}] → araçların yeni hali ve her tramvayın gördüğü vuruşlar
export function strikeCars(cars, trams) {
  const hits = [];
  const next = cars.map((car) => trams.reduce((c, tram, i) => {
    const nose = tram.points.at(-1);
    if (c.isGone || Math.abs(c.y) > LEVEL || Math.hypot(c.x - nose.x, c.z - nose.z) > REACH) return c;
    const hit = strike(c, tram);
    if (!hit) return c;
    hits.push({ tram: i, slow: hit.slow, closing: hit.closing, isFault: hit.isFault });
    return hit.car;
  }, car));
  return { cars: next, hits };
}

const toward = (v, step) => Math.sign(v) * Math.max(0, Math.abs(v) - step);

// Kazalı araç sürtünmeyle durur, bir süre sonra kaldırılır
export function stepWreck(car, dt) {
  const { vx, vz, spin, rest } = car.wreck;
  const speed = Math.hypot(vx, vz);
  const keep = speed > 0 ? Math.max(0, speed - FRICTION * dt) / speed : 0;
  const turn = Math.atan2(car.dz, car.dx) + spin * dt;
  const wreck = { vx: vx * keep, vz: vz * keep, spin: toward(spin, SPIN_FRICTION * dt), rest: speed < 0.05 ? rest + dt : 0 };
  if (wreck.rest > CLEAR_AFTER) return { ...car, v: 0, wreck: null, isGone: true };
  return { ...car, x: car.x + vx * dt, z: car.z + vz * dt, dx: Math.cos(turn), dz: Math.sin(turn), v: speed * keep, wreck };
}

// Raydaki kazalı araçların sürücüye engel olan noktaları
export const wreckPoints = (cars) => cars.filter((c) => c.wreck && !c.isGone && Math.abs(c.y) < LEVEL)
  .flatMap((c) => [-1, 0, 1].map((k) => ({ x: c.x + c.dx * c.half * k, z: c.z + c.dz * c.half * k })));
