import * as THREE from 'three';
import { std } from './masonry.js';
import { Parts } from './parts.js';

// Mathildenplatz'daki mahkemeler: altından tramvay geçen kumtaşı geçit, cam köprüler ve ön bahçe duvarı
const [PIER, SPRING, CROWN] = [0.7, 4.6, 7.1]; // kemerin ayağı, başladığı ve en yüksek olduğu yer, metre
const [BAND, EAVE, RIDGE] = [7.9, 10.1, 11.9];
const [FLOOR, TOP, POST_GAP] = [8.6, 11.7, 2.2]; // cam köprünün tabanı, tavanı ve dikme aralığı
const VOUSSOIR = 0.55;
const [WALL_H, BALUSTER_GAP] = [1.15, 0.42];

// İki nokta arasındaki yapıyı kendi ekseninde kurar: x boyuna, z enine
function between(parts, [ax, az, bx, bz]) {
  const length = Math.hypot(bx - ax, bz - az);
  parts.at((ax + bx) / 2, 0, (az + bz) / 2, -(bz - az) / length, (bx - ax) / length);
  return length;
}

const extrude = (shape, depth) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -depth / 2);

function archShape(half, top) {
  const shape = new THREE.Shape();
  const open = half - PIER;
  shape.moveTo(-half, 0).lineTo(-open, 0).lineTo(-open, SPRING);
  shape.absellipse(0, SPRING, open, CROWN - SPRING, Math.PI, 0, true);
  return shape.lineTo(open, 0).lineTo(half, 0).lineTo(half, top).lineTo(-half, top).closePath();
}

function voussoirs(half) {
  const open = half - PIER;
  const shape = new THREE.Shape();
  shape.absellipse(0, SPRING, open + VOUSSOIR, CROWN - SPRING + VOUSSOIR, Math.PI, 0, true);
  shape.absellipse(0, SPRING, open, CROWN - SPRING, 0, Math.PI, false);
  return shape;
}

function gable(length, depth) {
  const shape = new THREE.Shape();
  shape.moveTo(-depth / 2 - 0.35, EAVE).lineTo(depth / 2 + 0.35, EAVE).lineTo(0, RIDGE).closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: length, bevelEnabled: false }).translate(0, 0, -length / 2).rotateY(Math.PI / 2);
}

function passage(parts, m, line, depth) {
  const length = between(parts, line);
  const half = length / 2;
  parts.add(m.plaster, extrude(archShape(half, BAND), depth)).add(m.stone, extrude(voussoirs(half), depth + 0.24));
  parts.box(m.stone, length, EAVE - BAND, depth, 0, (BAND + EAVE) / 2, 0);
  parts.box(m.stone, length, 0.22, depth + 0.3, 0, BAND, 0).box(m.stone, length, 0.25, depth + 0.6, 0, EAVE - 0.1, 0).add(m.slate, gable(length, depth));
  for (const s of [-1, 1]) parts.box(m.stone, PIER + 0.1, SPRING, depth + 0.24, s * (half - PIER / 2), SPRING / 2, 0);
  const count = Math.floor(length / 1.05);
  for (let i = 0; i < count; i++) {
    if (i % 4 === 3) continue; // pencereler üçerli durur
    for (const s of [-1, 1]) parts.box(m.frame, 0.86, 1.2, 0.05, (i - (count - 1) / 2) * 1.05, BAND + 1.1, s * (depth / 2 + 0.02)).box(m.pane, 0.66, 1, 0.05, (i - (count - 1) / 2) * 1.05, BAND + 1.1, s * (depth / 2 + 0.04));
  }
}

function glassBridge(parts, m, line, width) {
  const length = between(parts, line);
  const n = Math.max(2, Math.round(length / POST_GAP));
  const gap = length / n;
  const height = TOP - FLOOR;
  parts.box(m.deck, length, 0.35, width, 0, FLOOR + 0.17, 0).box(m.steel, length, 0.16, width + 0.1, 0, TOP, 0);
  for (const side of [-1, 1]) {
    const z = side * (width / 2);
    parts.box(m.glass, length, height - 0.4, 0.03, 0, FLOOR + height / 2 + 0.15, z);
    for (const y of [FLOOR + 0.4, FLOOR + 1.35, TOP - 0.1]) parts.box(m.steel, length, 0.1, 0.12, 0, y, z);
    for (let i = 0; i <= n; i++) parts.box(m.steel, 0.09, height, 0.12, (i - n / 2) * gap, FLOOR + height / 2, z);
    for (let i = 0; i < n; i++) {
      const lean = (i < n / 2 ? 1 : -1) * Math.atan2(height, gap);
      parts.add(m.steel, new THREE.BoxGeometry(Math.hypot(gap, height), 0.06, 0.06).rotateZ(lean).translate((i + 0.5 - n / 2) * gap, FLOOR + height / 2, z));
    }
  }
}

function balustrade(parts, m, line) {
  const length = between(parts, line);
  const n = Math.max(1, Math.round(length / 4));
  parts.box(m.stone, length, 0.5, 0.4, 0, 0.25, 0).box(m.stone, length, 0.16, 0.46, 0, WALL_H, 0);
  for (let i = 0; i <= n; i++) parts.box(m.stone, 0.55, WALL_H + 0.1, 0.5, (i / n - 0.5) * length, (WALL_H + 0.1) / 2, 0);
  for (let d = BALUSTER_GAP; d < length; d += BALUSTER_GAP) parts.tube(m.stone, 0.09, WALL_H - 0.5, d - length / 2, 0.5, 0, 6);
}

export function buildCourts({ passage: arch, bridges, walls }) {
  const m = {
    stone: std(0x8b5f54), plaster: std(0xd9d2c2), slate: std(0x33373c, 0.6), frame: std(0xe9e6df, 0.6), pane: std(0x26313a, 0.12), deck: std(0xa7aaa8, 0.6),
    steel: std(0x7d8a88, 0.4, { metalness: 0.5 }), glass: std(0x9fc0bd, 0.05, { transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
  };
  const parts = new Parts();
  passage(parts, m, arch.line, arch.depth);
  bridges.forEach(({ line, width }) => glassBridge(parts, m, line, width));
  walls.forEach((line) => balustrade(parts, m, line));
  return parts.build();
}
