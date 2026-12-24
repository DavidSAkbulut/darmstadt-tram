import * as THREE from 'three';
import { emptyCrowd, stepCrowd } from '../sim/crowd.js';
import { deckTest } from './deck.js';
import { hash } from './geo.js';
import { instanced } from './models.js';
import { PLATFORM_Y } from './track.js';

const UP = new THREE.Vector3(0, 1, 0);
const LOOKS = 8;
const STANDING = 6;
const FRAMES = 6;
const CYCLE = 1.45; // bir tam yürüyüş döngüsünde alınan yol, metre
const SEAT_TOP = 0.46;
const DRIVER = 1; // sürücü için kullanılan kişi
const DRIVER_SEAT = [0.73, 0.16]; // koltuk, göz noktasının bu kadar altında ve arkasında
const LIMIT = Object.freeze({ walk: 60, sit: 44, stand: 30 });
const TINTS = [0xffffff, 0xd9dde6, 0xe6d8cc, 0xc9d2c6, 0xf1e4e4, 0xb9bfcc];
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// Aynı kişinin bütün kopyalarını tek çizimde tutan havuz
class Pool {
  constructor(source, material, limit, group, shadow) {
    this.mesh = instanced(source.geometry, material, limit, group, shadow);
    this.limit = limit;
    this.used = 0;
    this.hasMorph = Boolean(source.geometry.morphAttributes.position);
    if (this.hasMorph) { this.pose = { morphTargetInfluences: new Array(FRAMES).fill(0) }; this.mesh.setMorphAt(0, this.pose); }
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  }

  put(matrix, gait, tint) {
    if (this.used >= this.limit) return;
    this.mesh.setMatrixAt(this.used, matrix);
    this.mesh.setColorAt(this.used, tint);
    if (this.hasMorph) {
      const w = this.pose.morphTargetInfluences.fill(0);
      if (gait !== null) { const f = ((gait / CYCLE) % 1) * FRAMES; const k = Math.floor(f); w[k % FRAMES] = 1 - (f - k); w[(k + 1) % FRAMES] = f - k; }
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

// Sürücü üniforması: boyundan aşağısı lacivert
function uniform(source, geometry) {
  geometry.computeBoundingBox();
  const neck = (geometry.boundingBox.max.y - 0.25).toFixed(3);
  const material = source.clone();
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTall;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTall = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTall;')
      .replace('#include <map_fragment>', `#include <map_fragment>\nfloat cloth = step(vTall, ${neck}); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018,0.032,0.075) + diffuseColor.rgb*0.10, cloth);`);
  };
  return material;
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
export class People {
  constructor(map, paths, models) {
    this.group = new THREE.Group();
    this.reach = 170;
    this.walked = 0;
    this.isOnDeck = deckTest(map.platforms);
    this.walkers = map.walkers.map((w, i) => ({ w, speed: 1 + hash(i) * 0.6, phase: hash(i * 7) * 200, len: Math.hypot(w[2] - w[0], w[3] - w[1]) }));
    const people = models.people.meshes;
    const { map: skin } = people.person0.material;
    const cloth = new THREE.MeshStandardMaterial({ map: skin, roughness: 0.9 });
    this.inside = new THREE.MeshStandardMaterial({ map: skin, roughness: 0.9, emissiveMap: skin, emissive: 0xfff1d8, emissiveIntensity: 0 });
    const scan = new THREE.MeshStandardMaterial({ map: models.waiting.maps.waiting, roughness: 0.85 });
    const range = (n) => Array.from({ length: n }, (_, i) => i);
    range(STANDING).forEach((i) => models.waiting.meshes[`waiting${i}`].geometry.rotateY(Math.PI));
    this.pools = {
      walk: range(LOOKS).map((i) => new Pool(people[`person${i}`], cloth, LIMIT.walk, this.group, true)),
      sit: range(LOOKS).map((i) => new Pool(people[`sit${i}`], this.inside, LIMIT.sit, this.group, false)),
      stand: range(STANDING).map((i) => new Pool(models.waiting.meshes[`waiting${i}`], scan, LIMIT.stand, this.group, true)),
    };
    this.driver = new Pool(people[`sit${DRIVER}`], uniform(this.inside, people[`sit${DRIVER}`].geometry), 4, this.group, false);
    this.tints = TINTS.map((c) => new THREE.Color(c));
    this.bystanders = map.routes.round.stops.flatMap((stop, k) => this.waitersFor(stop, k, paths.round));
    this.places = new Map();
    this.crowd = emptyCrowd();
    this.temp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), k: new THREE.Vector3(), look: new THREE.Vector3() };
  }

  // Başka hattı bekleyenler: her durakta aynı yerde ayakta duran birkaç kişi
  waitersFor(stop, k, path) {
    if (stop.a === undefined) return [];
    return Array.from({ length: 5 }, (_, i) => {
      const r = (n) => hash(k * 31 + i * 7 + n);
      const at = path.at(stop.a + 3 + ((i + r(1) * 0.7) / 5) * (stop.b - stop.a - 6));
      const off = 3 + r(2) * 0.25;
      const [x, z] = [at.x - at.dz * off, at.z + at.dx * off];
      return { x, z, y: this.isOnDeck(x, z) ? PLATFORM_Y : 0, yaw: Math.atan2(-at.dx, -at.dz) + Math.PI / 2 + (r(3) - 0.5) * 1.7, look: (k * 5 + i) % STANDING, size: 0.96 + r(4) * 0.07 };
    });
  }

  setLamps(level) { this.inside.emissiveIntensity = level * 0.32; }

  put(kind, look, x, y, z, yaw, size, gait, seed) {
    const { m, q, p, k, look: eye } = this.temp;
    p.set(x, y, z).sub(this.camera.position);
    const far = p.length();
    if (far > this.reach || far < 0.85 || p.dot(eye) < -14) return;
    m.compose(p.set(x, y, z), q.setFromAxisAngle(UP, yaw), k.setScalar(size));
    this.pools[kind][look].put(m, gait, this.tints[seed % this.tints.length]);
  }

  // runners: çizilen tramvaylar, ilki oyuncununki
  update(dt, camera, runners) {
    this.walked += dt;
    this.camera = camera;
    camera.getWorldDirection(this.temp.look);
    this.stroll(this.walked);
    this.bystanders.forEach((b) => this.put('stand', b.look, b.x, b.y, b.z, b.yaw, b.size, null, 0));
    this.platform(runners[0], dt);
    runners.filter((r) => r.view.group.visible).forEach((r) => this.passengers(r));
    this.drivers(runners);
    Object.values(this.pools).flat().forEach((pool) => pool.flush());
    this.driver.flush();
  }

  stroll(time) {
    this.walkers.forEach(({ w, speed, phase, len }, i) => {
      const way = time * speed + phase;
      const d = way % (2 * len);
      const back = d > len;
      const t = (back ? 2 * len - d : d) / len;
      const yaw = Math.atan2(-(w[2] - w[0]), -(w[3] - w[1])) + (back ? Math.PI : 0);
      this.put('walk', i % LOOKS, w[0] + (w[2] - w[0]) * t, 0, w[1] + (w[3] - w[1]) * t, yaw, 0.95 + hash(i * 3) * 0.1, way, i);
    });
  }

  platform(runner, dt) {
    const { trip, path, route, view } = runner;
    if (this.runner !== runner) { this.runner = runner; this.crowd = emptyCrowd(); }
    const stop = trip.stops[trip.next];
    const { a, b } = route.stops[trip.next] ?? {};
    this.crowd = stepCrowd(this.crowd, {
      index: trip.next, dt, isOpen: trip.doors > 0 || trip.doorsWanted,
      stop: stop && { ...stop, from: a ?? stop.target - 28, to: b ?? stop.target + 1.5 },
      front: trip.motion.s, isClosing: trip.doors > 0 && !trip.doorsWanted,
      doors: view.layout.doors.map((d) => trip.motion.s - d.y),
    });
    const { floor } = view.layout;
    this.crowd.people.forEach((c) => {
      const at = path.at(c.along);
      const along = Math.atan2(-at.dx, -at.dz);
      // Bekleyen raya, yürüyen gittiği yöne bakar.
      const yaw = c.moving ? along - Math.atan2(c.dof, c.da) : along + Math.PI / 2 + c.turn * (c.mode === 'wait' ? 1 : 0.3);
      const [x, z] = [at.x - at.dz * c.off, at.z + at.dx * c.off];
      const inside = clamp01((1.55 - c.off) / 0.5);
      const ground = inside > 0 || this.isOnDeck(x, z) ? PLATFORM_Y : 0;
      this.put('walk', c.look, x, ground + (floor - ground) * inside, z, yaw, 0.95 + hash(c.id * 3) * 0.1, c.moving ? c.gait : null, c.id);
    });
  }

  // Kabin kamerasında oyuncu sürücünün yerindedir; o araçta sürücü çizilmez.
  drivers(runners) {
    const [down, back] = DRIVER_SEAT;
    runners.filter((r) => r.view.group.visible && !r.view.inCab).forEach(({ view }) => {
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
    seats.slice(0, Math.max(0, count - upright)).forEach((seat, i) => place(seat, SEAT_TOP, 'sit', (i * 5 + 3) % LOOKS, (hash(i * 9) - 0.5) * 0.25, i));
    standing.slice(0, upright).forEach((spot, i) => place(spot, 0, 'stand', (i * 5 + 1) % STANDING, hash(i * 4) * 6.28, 0));
  }
}
