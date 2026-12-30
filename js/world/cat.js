// Kedinin görüntüsü: models/cat.glb (tools/cat_model.py) iskeletini yürütür, koşturur ve tramvaya baktırır.
import * as THREE from 'three';

const SCALE = 1.2;
const STRIDE = Object.freeze({ walk: 0.42, run: 1.35 }); // metre; bir adım döngüsünde alınan yol
const BELOW = -600; // metre; gölgelendirici sefer sırasında takılmasın diye ilk karelerde burada çizilir
const WARM_FRAMES = 3;
const TURN = 7; // baş ve duruş geçişlerinin hızı, 1/saniye
const SHOW = 260; // metre
const CYCLE = Math.PI * 2;
// Bacakların döngüdeki sırası: yürürken tek tek, koşarken önler ve arkalar birlikte
const WALK_ORDER = Object.freeze({ hindL: 0, frontL: 0.25, hindR: 0.5, frontR: 0.75 });
const RUN_ORDER = Object.freeze({ hindL: 0, hindR: 0.08, frontL: 0.46, frontR: 0.54 });
const STAND = Object.freeze({ upper: 0, lower: 0, paw: 0 });

function legAt(phase, isHind, isRunning) {
  const a = phase * CYCLE;
  const lift = Math.max(0, Math.cos(a));
  const [swing, bend] = isRunning ? [0.82, 1.15] : [0.4, 0.72];
  const side = isHind ? -1 : 1; // diz öne, dirsek arkaya bükülür
  return { upper: swing * Math.sin(a) - side * lift * bend * 0.3, lower: side * bend * lift, paw: -side * bend * 0.85 * lift };
}

// kind: 'walk', 'run' ya da 'stand'; phase: adım döngüsü; look: başın dönüşü (radyan, sola artı)
export function poseCat(bones, kind, phase, look = 0, clock = 0) {
  const isRunning = kind === 'run';
  const order = isRunning ? RUN_ORDER : WALK_ORDER;
  Object.entries(order).forEach(([leg, offset]) => {
    const [name, side] = [leg.slice(0, -1), leg.at(-1)];
    const p = kind === 'stand' ? STAND : legAt(phase + offset, name === 'hind', isRunning);
    bones[`${name}A${side}`].rotation.z = p.upper;
    bones[`${name}B${side}`].rotation.z = p.lower;
    bones[`${name}C${side}`].rotation.z = p.paw;
  });
  const beat = kind === 'stand' ? 0 : Math.sin(phase * CYCLE);
  const flex = isRunning ? 0.24 * beat : 0;
  bones.root.rotation.z = isRunning ? -0.1 * beat : 0;
  bones.root.position.y = 0.225 + (isRunning ? 0.035 * Math.max(0, Math.cos(phase * CYCLE)) : 0.004 * Math.abs(beat));
  bones.spine.rotation.set(0, isRunning ? 0 : 0.07 * beat, flex);
  bones.chest.rotation.set(0, isRunning ? 0 : -0.05 * beat, -flex * 0.6);
  bones.neck.rotation.set(0, look * 0.45, isRunning ? -0.35 : 0);
  bones.head.rotation.set(0, look * 0.55, isRunning ? 0.3 : 0.02 * Math.sin(clock * 1.3));
  for (let i = 0; i < 6; i++) bones[`tail${i}`].rotation.set(0, 0.13 * Math.sin(clock * (kind === 'stand' ? 2.6 : 3.4) - i * 0.55), (isRunning ? 0.02 : -0.13) + 0.03 * Math.sin(clock * 1.7 - i));
}

export class CatView {
  constructor(scene, model) {
    this.group = model;
    this.group.scale.setScalar(SCALE);
    this.bones = {};
    model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; }
    });
    this.group.position.y = BELOW;
    [this.warm, this.phase, this.look] = [WARM_FRAMES, 0, 0];
    scene.add(this.group);
  }

  update(clock, dt, runner) {
    const { cat, motion } = runner.trip;
    if (this.warm > 0) { this.warm--; return; }
    this.group.visible = Boolean(cat) && cat.s - motion.s < SHOW;
    if (!this.group.visible) { this.last = null; return; }
    const moved = this.last?.s === cat.s ? Math.abs(cat.x - this.last.x) : 0;
    this.last = cat;
    const kind = moved < 1e-5 ? 'stand' : cat.phase === 'run' ? 'run' : 'walk';
    this.phase += moved / (STRIDE[kind] ?? 1);
    if (dt > 0 || !this.kind) this.kind = kind; // duraklatınca poz değişmez
    this.place(runner.path.at(cat.s), cat, motion.s, dt);
    poseCat(this.bones, this.kind, this.phase, this.look, clock);
  }

  // Kedi rayı dik geçer; başını gelen tramvaya çevirir
  place({ x, z, dx, dz }, cat, tram, dt) {
    const heading = cat.heading ?? 1;
    this.group.position.set(x - dz * cat.x, 0.03, z + dx * cat.x);
    this.group.rotation.y = Math.atan2(-dx * heading, -dz * heading);
    const isWatching = cat.phase !== 'run' && tram < cat.s;
    const goal = isWatching ? -heading * (cat.phase === 'walk' ? 0.75 : 1.25) : 0;
    this.look += (goal - this.look) * Math.min(1, dt * TURN);
  }
}
