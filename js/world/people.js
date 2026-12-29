import * as THREE from 'three';
import { emptyCrowd, stepCrowd } from '../sim/crowd.js';
import { strollAt } from '../sim/stroll.js';
import { deckTest } from './deck.js';
import { hash } from './geo.js';
import { instanced } from './models.js';
import { PLATFORM_Y } from './track.js';

const UP = new THREE.Vector3(0, 1, 0);
const LOOKS = 8;
const STANDING = 6;
const FRAMES = 16;
const CYCLES = [1.6, 1.5]; // bir tam yürüyüş döngüsünde alınan yol, metre: kadın, erkek (sırayla dizili)
const EASE = 7; // 1/saniye: dönüş ve duruş geçişinin hızı
const SEAT_TOP = 0.44;
const SITTERS = [0, 2, 3, 4, 5, 6, 7]; // açık mavi gömlekli kişi sürücüdür, yolcu olarak oturmaz
const HAIR = 0.45; // saç tellerinin saydamlık eşiği
const DRIVER_SEAT = [0.75, 0.21]; // koltuk, göz noktasının bu kadar altında ve arkasında
const SAME = 14; // metre; perona bu kadar yakın peron aynıdır
const DRIVERS = 12; // oyuncu ve on hattın tramvayı
const LIMIT = Object.freeze({ walk: 60, sit: 44, stand: 30 });
const TINTS = [0xffffff, 0x94b4df, 0xe5b69a, 0x90b39c, 0xd98e93, 0x9097ac, 0xe1ce92];

// Renk çeşitlemesini giysilere uygula, yüz ve saç rengini koru.
function clothing(material) {
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `
      #include <color_vertex>
      #ifdef USE_INSTANCING_COLOR
        vColor.rgb = mix(vColor.rgb,vec3(1.0),smoothstep(1.25,1.46,position.y));
        vColor.rgb *= 0.6+0.4*smoothstep(0.0,0.42,position.y);
      #endif`);
  };
  return material;
}

function footShadows(group) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const fade = ctx.createRadialGradient(32,32,0,32,32,32);
  fade.addColorStop(0, 'rgba(0,0,0,0.68)');
  fade.addColorStop(0.42, 'rgba(0,0,0,0.27)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0,0,64,64);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  return instanced(new THREE.PlaneGeometry(0.86,1.12).rotateX(-Math.PI/2).translate(0,0.018,0),
    mat, LIMIT.walk*LOOKS + LIMIT.stand*STANDING, group, false);
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// Aynı kişinin bütün kopyalarını tek çizimde tutan havuz
class Pool {
  constructor(source, material, limit, group, shadow, cycle = 1) {
    this.mesh = instanced(source.geometry, material, limit, group, shadow);
    this.mesh.receiveShadow = shadow;
    this.limit = limit;
    this.cycle = cycle;
    this.used = 0;
    this.hasMorph = Boolean(source.geometry.morphAttributes.position);
    if (this.hasMorph) { this.pose = { morphTargetInfluences: new Array(FRAMES).fill(0) }; this.mesh.setMorphAt(0, this.pose); }
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  }

  // stride: 0 ayakta duruş, 1 tam yürüyüş
  put(matrix, gait, tint, stride = 1) {
    if (this.used >= this.limit) return;
    this.mesh.setMatrixAt(this.used, matrix);
    this.mesh.setColorAt(this.used, tint);
    if (this.hasMorph) {
      const w = this.pose.morphTargetInfluences.fill(0);
      if (gait !== null) { const f = ((gait / this.cycle) % 1) * FRAMES; const k = Math.floor(f); w[k % FRAMES] = (1 - (f - k)) * stride; w[(k + 1) % FRAMES] = (f - k) * stride; }
      this.mesh.setMorphAt(this.used, this.pose);
    }
    this.used++;
  }

  flush() {
    this.mesh.count = this.used;
    this.mesh.visible = this.used > 0;
    this.used = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
    if (this.hasMorph) this.mesh.morphTexture.needsUpdate = true;
  }
}

const shuffled = (list, seed) => list.map((x, i) => [hash(i * 3.1 + seed), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

// Araç içindeki yerler: karışık sırayla dolan koltuklar ve kapı yanındaki ayakta yerler
function placesIn(layout) {
  const module = (y) => layout.modules.findIndex((m) => y >= m.front && y <= m.rear);
  return {
    seats: shuffled(layout.seats.filter(([, , y]) => y > layout.cabEnd + 0.3), layout.length),
    // Kabin bölmesinin önünde ve hemen arkasında kimse durmaz.
    standing: shuffled(layout.doors.filter((d) => d.w > 1).flatMap((d) => [[-0.55, -0.3], [-0.72, 0.4], [0.22, 0.75]].map(([x, y]) => [module(d.y), x, d.y + y])).filter(([, , y]) => y > layout.cabEnd + 0.6), 5),
  };
}

// Yayalar, duraktakiler, inip binenler ve araç içindeki yolcular
// Ortak peronda iki kez beklenmesin diye her peron bir kez sayılır
function platformsOnce(map, paths) {
  const all = ['round', '3round', '1round', '10round', '9round'].flatMap((key) => map.routes[key].stops.filter((x) => x.a !== undefined).map((stop) => ({ stop, path: paths[key], at: paths[key].at((stop.a + stop.b) / 2) })));
  return all.filter(({ at }, i) => !all.slice(0, i).some((o) => Math.hypot(o.at.x - at.x, o.at.z - at.z) < SAME && o.at.dx * at.dx + o.at.dz * at.dz > 0));
}

export class People {
  constructor(map, paths, models) {
    this.group = new THREE.Group();
    this.reach = 170;
    this.walked = 0;
    this.isOnDeck = deckTest(map.platforms);
    this.walkers = map.walkers.map((w, i) => ({ w, speed: 1.15 + hash(i) * 0.4, phase: hash(i * 7) * 200 }));
    const people = models.people.meshes;
    const skin = models.people.maps.people;
    const cloth = clothing(new THREE.MeshStandardMaterial({ map: skin, roughness: 0.86, alphaTest: HAIR, side: THREE.DoubleSide }));
    this.inside = new THREE.MeshStandardMaterial({ map: skin, roughness: 0.8, alphaTest: HAIR, side: THREE.DoubleSide, emissiveMap: skin, emissive: 0xfff1d8, emissiveIntensity: 0 });
    const scan = clothing(new THREE.MeshStandardMaterial({ map: models.waiting.maps.waiting, roughness: 0.85 }));
    this.shadows = footShadows(this.group);
    const range = (n) => Array.from({ length: n }, (_, i) => i);
    range(STANDING).forEach((i) => models.waiting.meshes[`waiting${i}`].geometry.rotateY(Math.PI));
    this.pools = {
      walk: range(LOOKS).map((i) => new Pool(people[`person${i}`], cloth, LIMIT.walk, this.group, true, CYCLES[i % 2])),
      sit: SITTERS.map((i) => new Pool(people[`sit${i}`], this.inside, LIMIT.sit, this.group, false)),
      stand: range(STANDING).map((i) => new Pool(models.waiting.meshes[`waiting${i}`], scan, LIMIT.stand, this.group, true)),
    };
    this.driver = new Pool(people.driver, this.inside, DRIVERS, this.group, false);
    this.tints = TINTS.map((c) => new THREE.Color(c));
    this.bystanders = platformsOnce(map, paths).flatMap(({ stop, path }, k) => this.waitersFor(stop, k, path));
    this.places = new Map();
    this.crowd = emptyCrowd();
    this.poise = new Map();
    this.temp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), k: new THREE.Vector3(), look: new THREE.Vector3() };
  }

  // Başka hattı bekleyenler: her durakta aynı yerde ayakta duran birkaç kişi
  waitersFor(stop, k, path) {
    if (stop.a === undefined) return [];
    return Array.from({ length: 5 }, (_, i) => {
      const r = (n) => hash(k * 31 + i * 7 + n);
      const at = path.at(stop.a + 3 + ((i + r(1) * 0.7) / 5) * (stop.b - stop.a - 6));
      const off = 3 + (stop.gap ?? 0) + r(2) * 0.25;
      const [x, z] = [at.x - at.dz * off, at.z + at.dx * off];
      return { x, z, y: this.isOnDeck(x, z) ? PLATFORM_Y : 0, yaw: Math.atan2(-at.dx, -at.dz) + Math.PI / 2 + (r(3) - 0.5) * 1.7, look: (k * 5 + i) % STANDING, size: 0.96 + r(4) * 0.07 };
    });
  }

  setLamps(level) { this.inside.emissiveIntensity = level * 0.32; }

  put(kind, look, x, y, z, yaw, size, gait, seed, stride) {
    const { m, q, p, k, look: eye } = this.temp;
    p.set(x, y, z).sub(this.camera.position);
    const far = p.length();
    if (far > this.reach || far < 0.85 || p.dot(eye) < -14) return;
    m.compose(p.set(x, y, z), q.setFromAxisAngle(UP, yaw), k.setScalar(size));
    if (kind !== 'sit' && y <= PLATFORM_Y && far < 44 && this.shadows.count < this.shadows.instanceMatrix.count) {
      this.shadows.setMatrixAt(this.shadows.count++, m);
    }
    this.pools[kind][look].put(m, gait, this.tints[kind === 'sit' ? 0 : seed % this.tints.length], stride);
  }

  // runners: çizilen tramvaylar, ilki oyuncununki
  update(dt, camera, runners) {
    this.walked += dt;
    this.camera = camera;
    this.shadows.count = 0;
    camera.getWorldDirection(this.temp.look);
    this.stroll(this.walked);
    this.bystanders.forEach((b, i) => {
      const shift = Math.sin(this.walked * (0.65 + hash(i)) + i * 7);
      this.put('stand', b.look, b.x, b.y, b.z, b.yaw + shift * 0.055, b.size, null, i);
    });
    this.platform(runners[0], dt);
    runners.filter((r) => r.view.isSeen).forEach((r) => this.passengers(r));
    this.drivers(runners);
    this.shadows.instanceMatrix.needsUpdate = true;
    Object.values(this.pools).flat().forEach((pool) => pool.flush());
    this.driver.flush();
  }

  stroll(time) {
    this.walkers.forEach(({ w, speed, phase }, i) => {
      const way = time * speed + phase;
      const at = strollAt(w, way);
      this.put('walk', i % LOOKS, at.x, 0, at.z, Math.atan2(-at.dx, -at.dz), 0.95 + hash(i * 3) * 0.1, way, i);
    });
  }

  // Duruş ile yürüyüş ve bakış yönü arasında yumuşak geçiş
  ease({ id, moving }, yaw, dt) {
    const last = this.poise.get(id) ?? { yaw, stride: moving ? 1 : 0 };
    const gap = Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw));
    const goal = moving ? 1 : 0;
    const next = { yaw: last.yaw + gap * Math.min(1, dt * EASE), stride: last.stride + (goal - last.stride) * Math.min(1, dt * EASE) };
    this.poise.set(id, next);
    return next;
  }

  platform(runner, dt) {
    const { trip, path, route, view } = runner;
    if (this.runner !== runner) { this.runner = runner; this.crowd = emptyCrowd(); this.poise.clear(); }
    const stop = trip.stops[trip.next];
    const { a, b } = route.stops[trip.next] ?? {};
    this.crowd = stepCrowd(this.crowd, {
      index: trip.next, dt, isOpen: trip.doors > 0 || trip.doorsWanted,
      stop: stop && { ...stop, from: a ?? stop.target - 28, to: b ?? stop.target + 1.5 },
      front: trip.motion.s, isClosing: trip.doors > 0 && !trip.doorsWanted,
      doors: view.layout.doors.filter((d) => !d.driver).map((d) => trip.motion.s - d.y),
    });
    if (this.poise.size > this.crowd.people.length + 60) { const ids = new Set(this.crowd.people.map((c) => c.id)); [...this.poise.keys()].filter((id) => !ids.has(id)).forEach((id) => this.poise.delete(id)); }
    const { floor } = view.layout;
    this.crowd.people.forEach((c) => {
      const at = path.at(c.along);
      const along = Math.atan2(-at.dx, -at.dz);
      // Bekleyen raya, yürüyen gittiği yöne bakar.
      const heading = c.moving ? along - Math.atan2(c.dof, c.da) : along + Math.PI / 2 + c.turn * (c.mode === 'wait' ? 1 : 0.3);
      const [x, z] = [at.x - at.dz * c.off, at.z + at.dx * c.off];
      const inside = clamp01((1.55 - c.off) / 0.5);
      const ground = inside > 0 || this.isOnDeck(x, z) ? PLATFORM_Y : 0;
      const { yaw, stride } = this.ease(c, heading, dt);
      this.put('walk', c.look, x, ground + (floor - ground) * inside, z, yaw, 0.95 + hash(c.id * 3) * 0.1, c.gait, c.id, stride);
    });
  }

  // Kabin kamerasında oyuncu sürücünün yerindedir; o araçta sürücü çizilmez.
  drivers(runners) {
    const [down, back] = DRIVER_SEAT;
    runners.filter((r) => r.view.isSeen && !r.view.inCab).forEach(({ view }) => {
      const at = view.eye.localToWorld(this.temp.p.set(0, -down, back));
      const { m, q, k } = this.temp;
      this.driver.put(m.compose(at, q.setFromAxisAngle(UP, view.modules[0].node.rotation.y), k.setScalar(1)), null, this.tints[0]);
    });
  }

  passengers({ view, trip, riders }) {
    const { layout, id } = view;
    if (!this.places.has(id)) this.places.set(id, placesIn(layout));
    const { seats, standing } = this.places.get(id);
    const count = riders ?? trip.passengers;
    const upright = Math.min(standing.length, Math.round(count * 0.12) + Math.max(0, count - seats.length));
    const place = ([module, x, y], height, kind, look, turn, i) => {
      const { node, mid } = view.modules[module];
      const [c, s, z] = [Math.cos(node.rotation.y), Math.sin(node.rotation.y), y - mid];
      this.put(kind, look, node.position.x + c * x + s * z, layout.floor + height, node.position.z - s * x + c * z, node.rotation.y + turn, 0.95, null, i);
    };
    seats.slice(0, Math.max(0, count - upright)).forEach((seat, i) => place(seat, SEAT_TOP, 'sit', (i * 5 + 3) % SITTERS.length, (hash(i * 9) - 0.5) * 0.25, i));
    standing.slice(0, upright).forEach((spot, i) => place(spot, 0, 'stand', (i * 5 + 1) % STANDING, hash(i * 4) * 6.28, 0));
  }
}
