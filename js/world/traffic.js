import * as THREE from 'three';
import { Path } from '../sim/path.js';
import { heightAt, linkLanes } from '../sim/lanes.js';
import { strikeCars, wreckPoints } from '../sim/collision.js';
import { buildNodes, isDemanded, placeCars, stepCars, stepNode } from '../sim/traffic.js';
import { blockers, streetPoints } from '../sim/yielding.js';
import { BETTY, busSign } from './bussigns.js';
import { hash } from './geo.js';
import { lampPatches } from './lamps.js';
import { instanced } from './models.js';
import { RoadLights } from './roadlights.js';

const CAR_COLORS = [0xb8bcc0, 0x1d2126, 0x6d747b, 0xe8e8e4, 0x243a63, 0x7d1f1f, 0x41504a, 0x9a8f7d];
const BUS_COLORS = [0xf5a000]; // Darmstadt'ın sarı otobüsleri
const KINDS = 5; // araba modelleri; otobüsler bunlardan sonra gelir
const BUSES = 2;
const LONG = KINDS + BUSES; // körüklü otobüs
const B_LINE = LONG + 1; // ilk normal otobüsün gövdesi, "B Betty" tabelası
const JOINT = -0.765; // körüğün otobüsün ortasına göre yeri, metre
const kindOf = (car, i) => (car.isLong ? LONG : car.isBetty ? B_LINE : car.isBus ? KINDS + (car.li % BUSES) : i % KINDS);
const REACH = 260; // metre; daha uzaktaki araç çizilmez
const FADE = 25; // görüş sınırında araç bu mesafede küçülerek kaybolur

// Şeridin başından geride kalan yer düz uzatılır
function placeAt(lane, s) {
  const p = lane.path.at(Math.max(0, s));
  const back = Math.min(0, s);
  return { x: p.x + p.dx * back, y: heightAt(lane, Math.max(0, s)), z: p.z + p.dz * back };
}

// Araç parçasının önü ve arkası şeridin üstündedir
function chord(lane, front, rear) {
  const [a, b] = [placeAt(lane, front), placeAt(lane, rear)];
  const flat = Math.hypot(a.x - b.x, a.z - b.z);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, pitch: Math.atan2(a.y - b.y, flat), yaw: Math.atan2(b.x - a.x, b.z - a.z) };
}

// Trafik: kırmızıda durur, öndeki aracı izler, Citytunnel'e iner.
export class Traffic {
  constructor(map, density, models) {
    this.group = new THREE.Group();
    this.lanes = linkLanes(map.lanes.map((l) => ({ path: new Path(l.p), x: l.x, y: l.y ?? null, isFast: Boolean(l.fast) })));
    this.nodes = buildNodes(map.nodes, this.lanes);
    this.cars = placeCars(this.lanes, density, hash);
    this.wrecks = [];
    this.onStreet = streetPoints(this.cars);
    this.lights = new RoadLights(this.lanes, this.nodes);
    this.group.add(this.lights.group);
    const skin = (map) => ({ paint: new THREE.MeshStandardMaterial({ map, roughness: 0.32, metalness: 0.25 }), rest: new THREE.MeshStandardMaterial({ map, roughness: 0.3 }) });
    const skins = [skin(models.cars.maps.cars), skin(models.street.maps.street)];
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2dc, emissiveIntensity: 1 });
    this.tailMat = new THREE.MeshStandardMaterial({ color: 0x550808, emissive: 0xff1a10, emissiveIntensity: 0.6 });
    // Beş araba ve iki otobüs modeli, bir de Betty; boya her araca özeldir.
    const rigid = (k, shape = k, signed = k - KINDS) => {
      const { meshes } = shape < KINDS ? models.cars : models.street;
      const { paint, rest } = skins[shape < KINDS ? 0 : 1];
      const count = this.cars.filter((c, i) => kindOf(c, i) === k).length;
      const body = meshes[`paint${shape}`];
      const shell = [body.geometry, meshes[`rest${shape}`].geometry];
      const { front, back } = body.userData;
      const sign = shape < KINDS ? null : busSign(signed);
      return [
        instanced(body.geometry, paint, count, this.group), instanced(meshes[`rest${shape}`].geometry, rest, count, this.group),
        instanced(lampPatches(shell, front, 0.26, 0.1), this.headMat, count, this.group, false), instanced(lampPatches(shell, back, 0.24, 0.09), this.tailMat, count, this.group, false),
        ...(sign ? [instanced(sign.geometry, sign.material, count, this.group, false)] : []),
      ];
    };
    const simple = Array.from({ length: KINDS + BUSES }, (_, k) => rigid(k));
    this.kinds = [...simple, this.bendy(models.bus18.meshes, this.cars.filter((c) => c.isLong).length), rigid(B_LINE, KINDS, BETTY)];
    this.colors = this.cars.map((c, i) => { const list = c.isBus ? BUS_COLORS : CAR_COLORS; return new THREE.Color(list[Math.floor(hash(i * 3 + 1) * list.length)]); });
  }

  // Körüklü otobüs: ön ve arka parça ayrı çizilir, renkleri köşelerdedir
  bendy(meshes, count) {
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25, side: THREE.DoubleSide });
    const rest = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, side: THREE.DoubleSide });
    const [front, back] = ['7', '7b'].map((n) => [meshes[`paint${n}`].geometry, meshes[`rest${n}`].geometry]);
    const make = (shell, lamp, material, sign) => [
      instanced(shell[0], paint, count, this.group), instanced(shell[1], rest, count, this.group),
      instanced(lampPatches(shell, lamp, 0.24, 0.12), material, count, this.group, false),
      instanced(sign.geometry, sign.material, count, this.group, false),
    ];
    return Object.assign(make(front, [0.98, 0.72, -1], this.headMat, busSign(BUSES, ['front', 'side'])), { tail: make(back, [1.14, 1.05, 1], this.tailMat, busSign(BUSES, ['rear'])) });
  }

  setLamps(level) { this.headMat.emissiveIntensity = 0.6 + level * 9; this.tailMat.emissiveIntensity = 0.4 + level * 3; this.lights.setLamps(level); }

  // claims: tramvayların kavşaklardan istediği yer (js/sim/yielding.js)
  // bodies: tramvay gövdeleri; geriye araçlara vuruşlar döner
  update(dt, claims, eye, bodies) {
    const claimed = claims.flatMap((c) => c.points);
    const stuck = blockers(claims, this.cars, this.lanes);
    this.nodes = this.nodes.map((n, k) => stepNode(n, isDemanded(n, claimed), dt, stuck.filter((b) => b.node === k).map((b) => b.li)));
    const { cars, hits } = strikeCars(stepCars(this.cars, this.lanes, this.nodes, dt, bodies), bodies);
    this.cars = cars;
    this.wrecks = wreckPoints(cars);
    this.onStreet = streetPoints(cars);
    this.lights.update(this.nodes);
    this.draw(eye);
    return hits;
  }

  // Kazalı körüklü otobüs düz bir gövde gibi savrulur
  drawBroken(kind, index, car, m, i) {
    const shift = (d) => new THREE.Matrix4().makeTranslation(0, 0, d);
    const { tail } = this.kinds[kind];
    const rear = m.clone().multiply(shift((car.half - JOINT) / 2));
    tail.forEach((mesh) => mesh.setMatrixAt(index, rear));
    tail[0].setColorAt(index, this.colors[i]);
    m.multiply(shift(-(car.half + JOINT) / 2));
  }

  draw(eye) {
    const [m, q, p, k, turn] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Euler(0, 0, 0, 'YXZ')];
    const used = this.kinds.map(() => 0);
    this.cars.forEach((c, i) => {
      const far = Math.hypot(c.x - eye.x, c.z - eye.z);
      if (c.isGone || far > REACH) return;
      const lane = this.lanes[c.li];
      k.setScalar(Math.max(0.001, Math.min(1, (REACH - far) / FADE)));
      const kind = kindOf(c, i);
      const put = (piece) => m.compose(p.set(piece.x, piece.y, piece.z), q.setFromEuler(turn.set(piece.pitch, piece.yaw, 0)), k);
      if (c.isLong && !c.wreck) {
        put(chord(lane, c.s + JOINT, c.s - c.half));
        this.kinds[kind].tail.forEach((mesh) => mesh.setMatrixAt(used[kind], m));
        this.kinds[kind].tail[0].setColorAt(used[kind], this.colors[i]);
        put(chord(lane, c.s + c.half, c.s + JOINT));
      } else {
        put({ x: c.x, y: c.y, z: c.z, pitch: lane.y ? Math.atan2(heightAt(lane, c.s + 2) - heightAt(lane, c.s - 2), 4) : 0, yaw: Math.atan2(-c.dx, -c.dz) });
        if (c.isLong) this.drawBroken(kind, used[kind], c, m, i);
      }
      this.kinds[kind].forEach((mesh) => mesh.setMatrixAt(used[kind], m));
      this.kinds[kind][0].setColorAt(used[kind]++, this.colors[i]);
    });
    this.kinds.flatMap((meshes, n) => (meshes.tail ? [[meshes, n], [meshes.tail, n]] : [[meshes, n]])).forEach(([meshes, n]) => {
      meshes.forEach((mesh) => { mesh.count = used[n]; mesh.instanceMatrix.needsUpdate = true; });
      if (meshes[0].instanceColor) meshes[0].instanceColor.needsUpdate = true;
    });
  }
}
