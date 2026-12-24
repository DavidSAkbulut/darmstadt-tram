import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Path } from '../sim/path.js';
import { hash } from './geo.js';
import { instanced } from './models.js';

const UP = new THREE.Vector3(0, 1, 0);
const CAR_COLORS = [0xb8bcc0, 0x1d2126, 0x6d747b, 0xe8e8e4, 0x243a63, 0x7d1f1f, 0x41504a, 0x9a8f7d];
const KINDS = 5;
const REACH = 260; // metre; daha uzaktaki araç çizilmez
const lampPair = ([x, y, z], w, h) => mergeGeometries([-x, x].map((at) => new THREE.BoxGeometry(w, h, 0.04).translate(at, y, z)));

// Trafik: şeritte ilerler, öndeki araca ve tramvay geçen kavşağa saygı gösterir.
export class Traffic {
  constructor(map, density, models) {
    this.group = new THREE.Group();
    this.lanes = map.lanes.map((l) => ({ path: new Path(l.p), stops: l.x.filter(([a]) => a > 12) }));
    this.cars = this.lanes.flatMap((lane, li) => {
      const n = Math.max(1, Math.round((lane.path.length / 75) * density));
      return Array.from({ length: n }, (_, i) => ({ li, s: ((i + hash(li * 9 + i) * 0.6) / n) * lane.path.length, v: 8, top: 10.5 + hash(li + i * 5) * 3 }));
    });
    const atlas = models.cars.maps.cars;
    const paint = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.32, metalness: 0.25 });
    const rest = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.3 });
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2dc, emissiveIntensity: 1 });
    this.tailMat = new THREE.MeshStandardMaterial({ color: 0x550808, emissive: 0xff1a10, emissiveIntensity: 0.6 });
    // Beş model; her araç sırayla birini alır, boyası kendine özeldir.
    this.kinds = Array.from({ length: KINDS }, (_, k) => {
      const count = this.cars.filter((_, i) => i % KINDS === k).length;
      const body = models.cars.meshes[`paint${k}`];
      const { front, back } = body.userData;
      return [
        instanced(body.geometry, paint, count, this.group), instanced(models.cars.meshes[`rest${k}`].geometry, rest, count, this.group),
        instanced(lampPair(front, 0.26, 0.1), this.headMat, count, this.group, false), instanced(lampPair(back, 0.24, 0.09), this.tailMat, count, this.group, false),
      ];
    });
    this.colors = this.cars.map((_, i) => new THREE.Color(CAR_COLORS[Math.floor(hash(i * 3 + 1) * CAR_COLORS.length)]));
  }

  setLamps(level) { this.headMat.emissiveIntensity = 0.6 + level * 9; this.tailMat.emissiveIntensity = 0.4 + level * 3; }

  // trams: [{x, z, radius}] kavşağı kapatan tramvaylar
  update(dt, trams, eye) {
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
    const used = this.kinds.map(() => 0);
    next.forEach((c, i) => {
      const { path } = this.lanes[c.li];
      const a = path.at(c.s);
      if (Math.hypot(a.x - eye.x, a.z - eye.z) > REACH) return;
      // Şeridin ucunda araç aniden belirmesin diye büyüyerek gelir.
      k.setScalar(Math.max(0.001, Math.min(1, c.s / 6, (path.length - c.s) / 6)));
      m.compose(p.set(a.x, 0, a.z), q.setFromAxisAngle(UP, Math.atan2(-a.dx, -a.dz)), k);
      const kind = i % KINDS;
      this.kinds[kind].forEach((mesh) => mesh.setMatrixAt(used[kind], m));
      this.kinds[kind][0].setColorAt(used[kind]++, this.colors[i]);
    });
    this.kinds.forEach((meshes, k) => {
      meshes.forEach((mesh) => { mesh.count = used[k]; mesh.instanceMatrix.needsUpdate = true; });
      if (meshes[0].instanceColor) meshes[0].instanceColor.needsUpdate = true;
    });
  }
}
