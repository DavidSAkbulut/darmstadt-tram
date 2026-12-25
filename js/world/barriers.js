// Hattın yanındaki korkuluklar, çitler, bahçe duvarları ve taflanlar. Her tür tek kutunun çoğaltılmasıdır.
import * as THREE from 'three';
import { hash } from './geo.js';

const UP = new THREE.Vector3(0, 1, 0);
const GAP = Object.freeze({ railing: 2.1, fence: 0.16 }); // direk ya da çubuk arası, metre
const std = (color, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const WALLS = [0xcfcbc0, 0xb9b2a5, 0x9c9a94, 0xd8d2c2];
const HEDGES = [0x36482a, 0x42532f, 0x2f4028];

const segments = (lines) => lines.flatMap(([h, line]) => line.slice(1).map((q, i) => {
  const p = line[i]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  return { h, l, x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, dx: (q[0] - p[0]) / l, dz: (q[1] - p[1]) / l };
})).filter((s) => s.l > 0.05);

// { x, y, z, yaw, size: [boy, yükseklik, en] }
const slab = (s, y, height, depth, extra = 0) => ({ x: s.x, y, z: s.z, yaw: Math.atan2(-s.dz, s.dx), size: [s.l + extra, height, depth] });
const posts = (s, gap, height, width) => {
  const n = Math.max(1, Math.round(s.l / gap));
  return Array.from({ length: n + 1 }, (_, k) => { const t = (k / n - 0.5) * s.l; return { x: s.x + s.dx * t, y: height / 2, z: s.z + s.dz * t, yaw: Math.atan2(-s.dz, s.dx), size: [width, height, width] }; });
};

const CELL = 400; // metre; görünmeyen kare çizilmez
function boxes(list, material, tints, group) {
  const cells = Map.groupBy(list, (b) => `${Math.floor(b.x / CELL)},${Math.floor(b.z / CELL)}`);
  const [m, q, p, k, c] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  cells.forEach((items) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, items.length);
    items.forEach((b, i) => {
      mesh.setMatrixAt(i, m.compose(p.set(b.x, b.y, b.z), q.setFromAxisAngle(UP, b.yaw), k.set(...b.size)));
      if (tints) mesh.setColorAt(i, c.setHex(tints[Math.floor(hash(Math.round(b.x / 14) + Math.round(b.z / 14) * 3) * tints.length)]));
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  });
}

export function buildBarriers({ railing, fence, wall, hedge }) {
  const group = new THREE.Group();
  const rails = segments(railing);
  boxes(rails.flatMap((s) => [slab(s, s.h, 0.06, 0.07), slab(s, s.h * 0.5, 0.04, 0.04), ...posts(s, GAP.railing, s.h, 0.06)]), std(0x9a9ea1, 0.4, 0.6), null, group);
  const fences = segments(fence);
  boxes(fences.flatMap((s) => [slab(s, s.h - 0.06, 0.04, 0.04), slab(s, 0.22, 0.04, 0.04), ...posts(s, 2.4, s.h, 0.07)]), std(0x3c4a42, 0.6, 0.3), null, group);
  const walls = segments(wall);
  boxes(walls.map((s) => slab(s, s.h / 2, s.h, 0.24, 0.12)), std(0xffffff, 0.92), WALLS, group);
  boxes(walls.map((s) => slab(s, s.h + 0.03, 0.07, 0.34, 0.16)), std(0x85827c, 0.9), null, group);
  // Taflan düz bir kutu gibi durmasın diye boyu kısa parçalara bölünür, her parça biraz farklıdır
  const bushes = segments(hedge).flatMap((s) => {
    const n = Math.max(1, Math.round(s.l / 0.9));
    return Array.from({ length: n }, (_, i) => { const t = ((i + 0.5) / n - 0.5) * s.l; const r = hash(s.x + s.z + i * 3.7); const h = s.h * (0.92 + r * 0.14); return { x: s.x + s.dx * t, y: h / 2, z: s.z + s.dz * t, yaw: Math.atan2(-s.dz, s.dx) + (r - 0.5) * 0.12, size: [s.l / n + 0.14, h, 0.8 + r * 0.2] }; });
  });
  boxes(bushes, std(0xffffff, 1), HEDGES, group);
  return group;
}
