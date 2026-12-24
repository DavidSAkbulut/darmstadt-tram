import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Path } from '../sim/path.js';
import { heightAt, linkLanes } from '../sim/lanes.js';
import { strikeCars, wreckPoints } from '../sim/collision.js';
import { buildNodes, isDemanded, placeCars, stepCars, stepNode } from '../sim/traffic.js';
import { hash } from './geo.js';
import { instanced } from './models.js';
import { RoadLights } from './roadlights.js';

const CAR_COLORS = [0xb8bcc0, 0x1d2126, 0x6d747b, 0xe8e8e4, 0x243a63, 0x7d1f1f, 0x41504a, 0x9a8f7d];
const BUS_COLORS = [0xf5a000]; // Darmstadt'ın sarı otobüsleri
const KINDS = 5; // araba modelleri; otobüsler bunlardan sonra gelir
const BUSES = 2;
const kindOf = (car, i) => (car.isBus ? KINDS + (car.li % BUSES) : i % KINDS);
const REACH = 260; // metre; daha uzaktaki araç çizilmez
const FADE = 25; // görüş sınırında araç bu mesafede küçülerek kaybolur
const lampPair = ([x, y, z], w, h) => mergeGeometries([-x, x].map((at) => new THREE.BoxGeometry(w, h, 0.04).translate(at, y, z)));

// Trafik: kırmızıda durur, öndeki aracı izler, Citytunnel'e iner.
export class Traffic {
  constructor(map, density, models) {
    this.group = new THREE.Group();
    this.lanes = linkLanes(map.lanes.map((l) => ({ path: new Path(l.p), x: l.x, y: l.y ?? null })));
    this.nodes = buildNodes(map.nodes, this.lanes);
    this.cars = placeCars(this.lanes, density, hash);
    this.wrecks = [];
    this.lights = new RoadLights(this.lanes, this.nodes);
    this.group.add(this.lights.group);
    const skin = (map) => ({ paint: new THREE.MeshStandardMaterial({ map, roughness: 0.32, metalness: 0.25 }), rest: new THREE.MeshStandardMaterial({ map, roughness: 0.3 }) });
    const skins = [skin(models.cars.maps.cars), skin(models.street.maps.street)];
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2dc, emissiveIntensity: 1 });
    this.tailMat = new THREE.MeshStandardMaterial({ color: 0x550808, emissive: 0xff1a10, emissiveIntensity: 0.6 });
    // Beş araba ve iki otobüs modeli; boya her araca özeldir.
    this.kinds = Array.from({ length: KINDS + BUSES }, (_, k) => {
      const { meshes } = k < KINDS ? models.cars : models.street;
      const { paint, rest } = skins[k < KINDS ? 0 : 1];
      const count = this.cars.filter((c, i) => kindOf(c, i) === k).length;
      const body = meshes[`paint${k}`];
      const { front, back } = body.userData;
      return [
        instanced(body.geometry, paint, count, this.group), instanced(meshes[`rest${k}`].geometry, rest, count, this.group),
        instanced(lampPair(front, 0.26, 0.1), this.headMat, count, this.group, false), instanced(lampPair(back, 0.24, 0.09), this.tailMat, count, this.group, false),
      ];
    });
    this.colors = this.cars.map((c, i) => { const list = c.isBus ? BUS_COLORS : CAR_COLORS; return new THREE.Color(list[Math.floor(hash(i * 3 + 1) * list.length)]); });
  }

  setLamps(level) { this.headMat.emissiveIntensity = 0.6 + level * 9; this.tailMat.emissiveIntensity = 0.4 + level * 3; this.lights.setLamps(level); }

  // claimed: tramvayların kapladığı ve birazdan geçeceği noktalar [{x, z}]
  // bodies: tramvay gövdeleri; geriye araçlara vuruşlar döner
  update(dt, claimed, eye, bodies) {
    this.nodes = this.nodes.map((n) => stepNode(n, isDemanded(n, claimed), dt));
    const { cars, hits } = strikeCars(stepCars(this.cars, this.lanes, this.nodes, dt), bodies);
    this.cars = cars;
    this.wrecks = wreckPoints(cars);
    this.lights.update(this.nodes);
    this.draw(eye);
    return hits;
  }

  draw(eye) {
    const [m, q, p, k, turn] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Euler(0, 0, 0, 'YXZ')];
    const used = this.kinds.map(() => 0);
    this.cars.forEach((c, i) => {
      const far = Math.hypot(c.x - eye.x, c.z - eye.z);
      if (c.isGone || far > REACH) return;
      const lane = this.lanes[c.li];
      k.setScalar(Math.max(0.001, Math.min(1, (REACH - far) / FADE)));
      turn.set(lane.y ? Math.atan2(heightAt(lane, c.s + 2) - heightAt(lane, c.s - 2), 4) : 0, Math.atan2(-c.dx, -c.dz), 0);
      m.compose(p.set(c.x, c.y, c.z), q.setFromEuler(turn), k);
      const kind = kindOf(c, i);
      this.kinds[kind].forEach((mesh) => mesh.setMatrixAt(used[kind], m));
      this.kinds[kind][0].setColorAt(used[kind]++, this.colors[i]);
    });
    this.kinds.forEach((meshes, n) => {
      meshes.forEach((mesh) => { mesh.count = used[n]; mesh.instanceMatrix.needsUpdate = true; });
      if (meshes[0].instanceColor) meshes[0].instanceColor.needsUpdate = true;
    });
  }
}
