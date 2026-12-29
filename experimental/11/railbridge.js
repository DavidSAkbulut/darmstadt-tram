// Eberstadt'taki ana hat: caddenin ve tramvayın üstünden geçen köprüde balast, travers ve raylar
import * as THREE from 'three';
import { Batch } from '../../js/world/geo.js';

const TRACKS = [-6.4, -2.1, 2.1, 6.4]; // rayların eksene uzaklığı, metre
const [GAUGE, SLEEPER_EVERY] = [1.435, 0.7];
const [BALLAST_Y, SLEEPER_Y, RAIL_Y] = [0.06, 0.1, 0.24];

const at = ([x, z, y, rx, rz], off, lift) => [x + rx * off, y + lift, z + rz * off];

function strip(batch, rows, from, to, lift) {
  rows.slice(1).forEach((q, i) => {
    const p = rows[i];
    const points = [at(p, from, lift), at(p, to, lift), at(q, to, lift), at(q, from, lift)];
    const [a, b, c] = points.map((v) => new THREE.Vector3(...v));
    const isUp = b.sub(a).cross(c.sub(a)).y > 0;
    batch.quad(isUp ? points : points.reverse(), [0, 1, 0], { uv: points.map((v) => [v[0] / 3, v[2] / 3]) });
  });
}

function sleepers(rows, material) {
  const spots = rows.slice(1).flatMap((q, i) => {
    const p = rows[i];
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / SLEEPER_EVERY));
    return Array.from({ length: n }, (_, k) => p.map((v, j) => (typeof v === 'number' ? v + ((q[j] - v) * k) / n : v)));
  });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.12, 0.26), material, spots.length * TRACKS.length);
  const pose = new THREE.Object3D();
  spots.forEach((row, i) => TRACKS.forEach((off, k) => {
    pose.position.set(...at(row, off, SLEEPER_Y));
    pose.rotation.y = Math.atan2(-row[4], row[3]);
    pose.updateMatrix();
    mesh.setMatrixAt(i * TRACKS.length + k, pose.matrix);
  }));
  mesh.computeBoundingSphere();
  return mesh;
}

export function buildRailBridge(grades) {
  const group = new THREE.Group();
  const bridge = grades.find((g) => g.name === 'Bahn');
  if (!bridge) return group;
  const [ballast, rails] = [new Batch({ uv: 2 }), new Batch({ uv: 2 })];
  const { rows } = bridge;
  const half = Math.min(...rows.map((r) => r[5])) - 0.5;
  strip(ballast, rows, -half, half, BALLAST_Y);
  TRACKS.forEach((off) => [-1, 1].forEach((s) => { const edge = off + (s * GAUGE) / 2; strip(rails, rows, edge - 0.05, edge + 0.05, RAIL_Y); }));
  const stone = new THREE.MeshStandardMaterial({ color: 0x6f675d, roughness: 1 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8d8a86, roughness: 0.4, metalness: 0.7 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.95 });
  const bed = new THREE.Mesh(ballast.build(), stone);
  bed.receiveShadow = true;
  group.add(bed, new THREE.Mesh(rails.build(), steel), sleepers(rows, wood));
  return group;
}
