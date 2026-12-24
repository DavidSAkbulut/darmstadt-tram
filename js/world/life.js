import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Path } from '../sim/path.js';
import { hash } from './geo.js';
import { PLATFORM_Y } from './track.js';

const plain = (g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; };
const box = (w, h, d, x, y, z) => plain(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
const UP = new THREE.Vector3(0, 1, 0);
const CAR_COLORS = [0xb8bcc0, 0x1d2126, 0x6d747b, 0xe8e8e4, 0x243a63, 0x7d1f1f, 0x41504a, 0x9a8f7d];
const CLOTHES = [0x2a3242, 0x6b2f2f, 0x3b4a3c, 0x8a7a5e, 0x1c1d22, 0x54607a, 0xa06a3a, 0x7a8790, 0x3f2f4a];
const wedge = (pts, w) => {
  const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b)));
  return plain(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2));
};

function instanced(geometry, material, count, group, shadow = true) {
  const m = new THREE.InstancedMesh(geometry, material, count);
  m.castShadow = shadow; m.frustumCulled = false; m.count = count;
  group.add(m);
  return m;
}

// Trafik: şeritte ilerler, öndeki araca ve tramvay geçen kavşağa saygı gösterir.
export class Traffic {
  constructor(map, density) {
    this.group = new THREE.Group();
    this.lanes = map.lanes.map((l) => ({ path: new Path(l.p), stops: l.x.filter(([a]) => a > 12) }));
    this.cars = this.lanes.flatMap((lane, li) => {
      const n = Math.max(1, Math.round((lane.path.length / 75) * density));
      return Array.from({ length: n }, (_, i) => ({ li, s: ((i + hash(li * 9 + i) * 0.6) / n) * lane.path.length, v: 8, top: 10.5 + hash(li + i * 5) * 3 }));
    });
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.35 });
    const count = this.cars.length;
    this.body = instanced(wedge([[-2.1, 0.32], [2.1, 0.32], [2.12, 0.72], [1.95, 0.9], [1.0, 0.98], [-1.9, 1.0], [-2.12, 0.86]], 1.66), paint, count, this.group);
    this.glass = instanced(wedge([[-1.75, 0.98], [0.95, 0.97], [0.2, 1.42], [-1.15, 1.45]], 1.42), new THREE.MeshStandardMaterial({ color: 0x0c1013, roughness: 0.08 }), count, this.group);
    const wheel = (x, z) => plain(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 14).rotateZ(Math.PI / 2).translate(x, 0.32, z));
    this.wheels = instanced(mergeGeometries([wheel(-0.78, -1.3), wheel(0.78, -1.3), wheel(-0.78, 1.3), wheel(0.78, 1.3)]), new THREE.MeshStandardMaterial({ color: 0x0e0e10, roughness: 0.9 }), count, this.group);
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2dc, emissiveIntensity: 1 });
    this.tailMat = new THREE.MeshStandardMaterial({ color: 0x550808, emissive: 0xff1a10, emissiveIntensity: 0.6 });
    this.heads = instanced(mergeGeometries([box(0.34, 0.13, 0.05, -0.6, 0.7, -2.18), box(0.34, 0.13, 0.05, 0.6, 0.7, -2.18)]), this.headMat, count, this.group, false);
    this.tails = instanced(mergeGeometries([box(0.36, 0.12, 0.05, -0.62, 0.76, 2.18), box(0.36, 0.12, 0.05, 0.62, 0.76, 2.18)]), this.tailMat, count, this.group, false);
    this.cars.forEach((c, i) => this.body.setColorAt(i, new THREE.Color(CAR_COLORS[Math.floor(hash(i * 3 + 1) * CAR_COLORS.length)])));
  }

  setLamps(level) { this.headMat.emissiveIntensity = 0.6 + level * 9; this.tailMat.emissiveIntensity = 0.4 + level * 3; }

  // trams: [{x, z, radius}] kavşağı kapatan tramvaylar
  update(dt, trams) {
    const next = this.cars.map((c, i) => {
      const lane = this.lanes[c.li];
      let gap = Infinity;
      this.cars.forEach((o, j) => { if (j !== i && o.li === c.li && o.s > c.s) gap = Math.min(gap, o.s - c.s - 7); });
      for (const [a, , x, z] of lane.stops) {
        const isClosed = trams.some((t) => Math.hypot(t.x - x, t.z - z) < t.radius);
        if (isClosed && a - 6 > c.s) gap = Math.min(gap, a - 8 - c.s);
      }
      const goal = Math.min(c.top, Math.sqrt(Math.max(0, 2 * 2.6 * (gap - 1))));
      const v = c.v + Math.max(-5 * dt, Math.min(1.8 * dt, goal - c.v));
      const s = c.s + v * dt;
      return s > lane.path.length ? { ...c, s: 0, v } : { ...c, s, v };
    });
    this.cars = next;
    const [m, q, p, k] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()];
    next.forEach((c, i) => {
      const { path } = this.lanes[c.li];
      const a = path.at(c.s);
      // Şeridin ucunda araç aniden belirmesin diye büyüyerek gelir.
      k.setScalar(Math.max(0.001, Math.min(1, c.s / 6, (path.length - c.s) / 6)));
      m.compose(p.set(a.x, 0, a.z), q.setFromAxisAngle(UP, Math.atan2(-a.dx, -a.dz)), k);
      [this.body, this.glass, this.wheels, this.heads, this.tails].forEach((mesh) => mesh.setMatrixAt(i, m));
    });
    [this.body, this.glass, this.wheels, this.heads, this.tails].forEach((mesh) => { mesh.instanceMatrix.needsUpdate = true; });
  }
}

const personParts = () => ({
  cloth: mergeGeometries([plain(new THREE.CapsuleGeometry(0.2, 0.42, 4, 10).scale(1, 1, 0.72).translate(0, 1.18, 0)), plain(new THREE.CapsuleGeometry(0.06, 0.45, 3, 6).translate(-0.27, 1.12, 0)), plain(new THREE.CapsuleGeometry(0.06, 0.45, 3, 6).translate(0.27, 1.12, 0))]),
  legs: mergeGeometries([plain(new THREE.CapsuleGeometry(0.085, 0.66, 3, 8).translate(-0.1, 0.42, 0)), plain(new THREE.CapsuleGeometry(0.085, 0.66, 3, 8).translate(0.1, 0.42, 0))]),
  head: mergeGeometries([plain(new THREE.SphereGeometry(0.125, 12, 10).scale(1, 1.18, 1).translate(0, 1.63, 0))]),
});

// Yayalar: gezenler + duraklarda bekleyenler
export class People {
  constructor(map, paths, maxWaiting = 40) {
    this.group = new THREE.Group();
    this.walkers = map.walkers.map((w, i) => ({ w, speed: 1 + hash(i) * 0.6, phase: hash(i * 7) * 200, len: Math.hypot(w[2] - w[0], w[3] - w[1]) }));
    this.total = this.walkers.length + maxWaiting;
    const parts = personParts();
    const cloth = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    this.meshes = [instanced(parts.cloth, cloth, this.total, this.group), instanced(parts.legs, cloth.clone(), this.total, this.group), instanced(parts.head, cloth.clone(), this.total, this.group)];
    const skin = [0xe0b394, 0xc98f6c, 0x8a5a3c, 0xeec4a4, 0x6d4630];
    for (let i = 0; i < this.total; i++) {
      this.meshes[0].setColorAt(i, new THREE.Color(CLOTHES[Math.floor(hash(i * 5 + 2) * CLOTHES.length)]));
      this.meshes[1].setColorAt(i, new THREE.Color([0x1d2028, 0x2b3446, 0x4a4338, 0x26262a][i % 4]));
      this.meshes[2].setColorAt(i, new THREE.Color(skin[Math.floor(hash(i * 11) * skin.length)]));
    }
    this.paths = paths;
    this.maxWaiting = maxWaiting;
  }

  update(time, path, stop) {
    const [m, q, p, k] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
    const put = (i, x, y, z, yaw, size) => { m.compose(p.set(x, y, z), q.setFromAxisAngle(UP, yaw), k.setScalar(size)); this.meshes.forEach((mesh) => mesh.setMatrixAt(i, m)); };
    this.walkers.forEach(({ w, speed, phase, len }, i) => {
      const d = (time * speed + phase) % (2 * len);
      const back = d > len;
      const t = (back ? 2 * len - d : d) / len;
      const yaw = Math.atan2(-(w[2] - w[0]), -(w[3] - w[1])) + (back ? Math.PI : 0);
      put(i, w[0] + (w[2] - w[0]) * t, Math.abs(Math.sin(time * speed * 4.2 + phase)) * 0.045, w[1] + (w[3] - w[1]) * t, yaw, 0.93 + hash(i * 3) * 0.14);
    });
    for (let j = 0; j < this.maxWaiting; j++) {
      const i = this.walkers.length + j;
      if (!stop || j >= stop.waiting) { put(i, 0, -50, 0, 0, 0.001); continue; }
      const a = path.at(stop.target - 3 - hash(j * 7 + 1) * 24);
      const off = 1.95 + hash(j * 13 + 5) * 1.1;
      put(i, a.x - a.dz * off, PLATFORM_Y, a.z + a.dx * off, Math.atan2(-a.dx, -a.dz) + Math.PI / 2 + (hash(j) - 0.5) * 1.6, 0.93 + hash(j * 3) * 0.14);
    }
    this.meshes.forEach((mesh) => { mesh.instanceMatrix.needsUpdate = true; });
  }
}
