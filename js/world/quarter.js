import * as THREE from 'three';
import { decal } from './ground.js';
import { Batch, ribbon } from './geo.js';
import { edges, outward, std } from './masonry.js';
import { Parts } from './parts.js';

// Rhein-/Neckarstraße: düz saçaklar, camlı korkuluk, peron şeridi, sütunlu geçit, balkonlar, bisiklet şeridi
const DECK = 0.25; // peron yüksekliği
const [ROOF_Y, POST_GAP] = [2.85, 2.8];
const [EDGE, STRIPE] = [1.42, 0.3]; // metre: ray ekseninden peron kenarına, bir şeridin eni
const [COLUMN_GAP, COLUMN_H] = [5.2, 3.6];
const [FLOORS, FLOOR_H, FIRST] = [3, 3.2, 3.5];

export function flatShelter(parts, m, [x, z, nx, nz, length, width]) {
  const back = -width / 2 + 0.1;
  const n = Math.max(1, Math.round(length / POST_GAP)); const gap = length / n;
  parts.at(x, DECK, z, nx, nz).box(m.roof, length + 1, 0.14, width + 0.9, 0, ROOF_Y, 0.35).box(m.steel, length + 1, 0.2, 0.08, 0, ROOF_Y - 0.03, width / 2 + 0.8);
  for (let i = 0; i <= n; i++) {
    const at = (i - n / 2) * gap;
    parts.box(m.steel, 0.12, ROOF_Y, 0.16, at, ROOF_Y / 2, back).box(m.steel, 0.09, 0.14, width + 0.6, at, ROOF_Y - 0.12, 0.25);
    if (i === n) break;
    const mid = at + gap / 2;
    parts.box(i === 2 ? m.paper : m.clear, gap - 0.14, 1.95, 0.03, mid, 1.3, back);
    for (const y of [0.3, 1.05, 2.3]) parts.box(m.steel, gap, 0.05, 0.05, mid, y, back);
    if (i !== 2) parts.box(m.mesh, gap - 0.5, 0.04, 0.42, mid, 0.46, back + 0.45).box(m.mesh, gap - 0.5, 0.42, 0.03, mid, 0.78, back + 0.22).box(m.steel, 0.06, 0.45, 0.35, mid, 0.23, back + 0.45);
  }
  parts.box(m.light, length * 0.9, 0.03, 0.09, 0, ROOF_Y - 0.1, 0.5);
}

// Peron kenarındaki beyaz-kırmızı-beyaz şerit
export function stripes(parts, m, path, { a, b }, base) {
  parts.frame.identity();
  const count = Math.ceil((b - a) / 3);
  [m.white, m.red, m.white].forEach((material, k) => {
    const off = EDGE + STRIPE * (k + 0.5);
    const line = Array.from({ length: count + 1 }, (_, i) => { const p = path.at(a + 0.4 + ((b - a - 0.8) * i) / count); return [p.x - p.dz * off, p.z + p.dx * off]; });
    const strip = new Batch({});
    ribbon(strip, line, 0, STRIPE, base + 0.012);
    parts.add(material, strip.build());
  });
}

function fence(parts, m, line) {
  line.slice(1).forEach((q, i) => {
    const p = line[i]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); const n = Math.max(1, Math.round(l / 2));
    parts.at((p[0] + q[0]) / 2, DECK, (p[1] + q[1]) / 2, -(q[1] - p[1]) / l, (q[0] - p[0]) / l);
    parts.box(m.steel, l, 0.06, 0.09, 0, 1.08, 0).box(m.glass, l, 0.75, 0.02, 0, 0.58, 0);
    for (let k = 0; k <= n; k++) parts.box(m.steel, 0.07, 1.08, 0.07, (k / n - 0.5) * l, 0.54, 0);
  });
}

// Üst katları taşıyan beyaz sütunlar, dış kenarın hemen içinde
function columns(parts, m, ring) {
  edges(outward(ring)).filter((e) => e.l > 4).forEach(({ x, z, l, nx, nz }) => {
    const n = Math.max(1, Math.round(l / COLUMN_GAP)); parts.at(x, 0, z, nx, nz);
    for (let i = 0; i <= n; i++) parts.box(m.white, 0.42, COLUMN_H, 0.42, (i / n - 0.5) * (l - 0.8), COLUMN_H / 2, -0.4);
  });
}

// Caddeye bakan cephede ikişerli balkonlar, altta dükkân tenteleri
function balconies(parts, m, ring) {
  edges(outward(ring)).filter((e) => e.l > 12 && e.nz > 0.5).forEach(({ x, z, l, nx, nz }) => {
    const n = Math.max(1, Math.round(l / 7.2)); parts.at(x, 0, z, nx, nz);
    for (let i = 0; i < n; i++) {
      const at = ((i + 0.5) / n - 0.5) * l;
      parts.box(m.awning, 4.6, 0.5, 0.25, at, 3.2, 0.13);
      for (let f = 0; f < FLOORS; f++) {
        const y = FIRST + f * FLOOR_H;
        parts.box(m.dark, 3.6, 2.5, 0.06, at, y + 1.4, 0.03).box(m.door, 1.5, 2.1, 0.05, at - 0.8, y + 1.2, 0.08).box(m.door, 1.2, 1.3, 0.05, at + 0.95, y + 1.6, 0.08);
        parts.box(m.white, 3.8, 0.16, 1.1, at, y + 0.08, 0.55).box(m.panel, 3.8, 0.85, 0.05, at, y + 0.6, 1.08).box(m.steel, 3.8, 0.05, 0.07, at, y + 1.1, 1.08);
        for (const s of [-1, 1]) parts.box(m.white, 0.14, FLOOR_H, 1.1, at + s * 1.9, y + FLOOR_H / 2, 0.55);
      }
    }
  });
}

export function buildQuarter({ arcade, homes, fences, bike }) {
  const m = {
    white: std(0xe6e4de), steel: std(0x8d8a83, 0.45, { metalness: 0.5 }), awning: std(0x9c2f2a), dark: std(0x4a4742), panel: std(0xb9bdb8, 0.6), door: std(0x26313a, 0.15),
    glass: std(0x9fb6bd, 0.06, { transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }),
  };
  const parts = new Parts();
  fences.forEach((line) => fence(parts, m, line));
  columns(parts, m, arcade);
  balconies(parts, m, homes);
  const [red, group] = [new Batch({}), parts.build()];
  ribbon(red, bike, 0, 1.5, 0.007);
  const lane = new THREE.Mesh(red.build(), decal({ color: 0x7d4440, roughness: 0.85 }));
  lane.receiveShadow = true;
  group.add(lane);
  return group;
}
