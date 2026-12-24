import * as THREE from 'three';
import { aspectOf } from '../sim/traffic.js';
import { Batch, ribbon } from './geo.js';
import { decal } from './ground.js';

const HEAD_Y = 2.75;
const LAMPS = [{ y: 0.28, color: 0xff2a14, on: ['red', 'ready'] }, { y: 0, color: 0xffa51e, on: ['amber', 'ready'] }, { y: -0.28, color: 0x1fe06a, on: ['green'] }];
const OFF = new THREE.Color(0x0a0b0b);

// Araçlar için trafik ışıkları ve durma çizgileri; her durma noktasında bir direk
export class RoadLights {
  constructor(lanes, nodes) {
    this.group = new THREE.Group();
    this.power = 2.4;
    const lines = new Batch({});
    this.posts = lanes.flatMap(({ path, x }, li) => x.map(([stop, , node, phase, crosses, px, pz]) => {
      const at = path.at(stop);
      ribbon(lines, [[at.x - at.dz * -1.35, at.z + at.dx * -1.35], [at.x - at.dz * 1.35, at.z + at.dx * 1.35]], 0, 0.4, 0.012);
      return { li, node, phase, crosses: crosses === 1, x: px, z: pz, yaw: Math.atan2(-at.dx, -at.dz) };
    }));
    const n = this.posts.length;
    const inst = (geometry, material, castShadow = false) => { const m = new THREE.InstancedMesh(geometry, material, n); m.frustumCulled = false; m.castShadow = castShadow; this.group.add(m); return m; };
    const grey = new THREE.MeshStandardMaterial({ color: 0x5d6366, roughness: 0.5, metalness: 0.5 });
    const black = new THREE.MeshStandardMaterial({ color: 0x0c0d0e, roughness: 0.6 });
    const post = inst(new THREE.CylinderGeometry(0.055, 0.065, 3.1, 8).translate(0, 1.55, 0), grey, true);
    const head = inst(new THREE.BoxGeometry(0.34, 0.95, 0.2).translate(0, HEAD_Y, 0.12), black, true);
    this.lamps = LAMPS.map((l) => inst(new THREE.CircleGeometry(0.105, 16).translate(0, HEAD_Y + l.y, 0.225), new THREE.MeshBasicMaterial()));
    const [m, q, one, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1), new THREE.Vector3(0, 1, 0)];
    this.posts.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.x, 0, p.z), q.setFromAxisAngle(up, p.yaw), one);
      [post, head, ...this.lamps].forEach((mesh) => mesh.setMatrixAt(i, m));
    });
    this.group.add(new THREE.Mesh(lines.build(), decal({ color: 0xc9cac5, roughness: 0.7, side: THREE.DoubleSide })));
    this.shown = this.posts.map(() => '');
    this.update(nodes);
  }

  setLamps(level) { this.power = 2.4 + level * 1.6; this.shown = this.shown.map(() => ''); }

  update(nodes) {
    const next = this.posts.map((p) => aspectOf(nodes[p.node], p.phase, p.crosses, p.li));
    if (next.every((a, i) => a === this.shown[i])) return;
    const lit = LAMPS.map((l) => new THREE.Color(l.color).multiplyScalar(this.power));
    next.forEach((aspect, i) => this.lamps.forEach((mesh, k) => mesh.setColorAt(i, LAMPS[k].on.includes(aspect) ? lit[k] : OFF)));
    this.lamps.forEach((mesh) => { mesh.instanceColor.needsUpdate = true; });
    this.shown = next;
  }
}
