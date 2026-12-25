// Modau deresi: oyulmuş yatak, akan su ve caddeyi taşıyan köprünün korkulukları.
import * as THREE from 'three';
import { Batch, hash } from './geo.js';
import { Parts } from './parts.js';
import { snowed } from './snowed.js';
import { textTexture } from './text.js';

const [BED, SURFACE] = [-2.3, -1.85]; // metre: yatağın ve suyun kotu
const FLOW = 0.35; // doku hızı, saniyede tekrar
// Korkuluğun uçları; köprünün iki yanında kıyıya kadar uzanır
const RAILS = [[[156.9, 6136.5], [157.7, 6146.5], [159.4, 6158]], [[166.9, 6133.5], [168.2, 6143.7], [169.8, 6153]]];
const std = (color, roughness = 0.9, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

const grass = () => { const t = textTexture(256, 256, (c, w, h) => {
  c.fillStyle = '#3f4c2b'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) { c.fillStyle = ['#52622f', '#34421f', '#6a5a33', '#5c4a2a'][Math.floor(hash(i * 1.3) * 4)]; c.fillRect(hash(i * 2.9) * w, hash(i * 4.7) * h, 2 + hash(i) * 4, 5 + hash(i * 6.1) * 7); }
}); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

const ripples = () => { const t = textTexture(256, 512, (c, w, h) => {
  c.fillStyle = '#2b352a'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${hash(i) < 0.5 ? '128,142,126' : '16,22,16'},${0.04 + hash(i * 3.3) * 0.09})`; c.beginPath(); c.ellipse(hash(i * 2.1) * w, hash(i * 5.7) * h, 1 + hash(i * 1.9) * 2.5, 22 + hash(i * 8.3) * 60, 0, 0, 7); c.fill(); }
}); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

// Çizgi boyunca enine kesit: [yana, kot] noktaları arasında şeritler
function sweep(line, profile, along) {
  const batch = new Batch({ uv: 2 }); let s = 0;
  const normals = line.map((_, i) => { const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const at = (i, [off, y]) => [line[i][0] + normals[i][0] * off, y, line[i][1] + normals[i][1] * off];
  for (let i = 0; i < line.length - 1; i++) {
    const l = Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
    for (let k = 0; k < profile.length - 1; k++) {
      const [p, q] = [profile[k], profile[k + 1]]; const [dx, dy] = [q[0] - p[0], q[1] - p[1]]; const d = Math.hypot(dx, dy);
      const n = [(-dy / d) * normals[i][0], dx / d, (-dy / d) * normals[i][1]];
      batch.quad([at(i, p), at(i, q), at(i + 1, q), at(i + 1, p)], n, { uv: [[p[0] / along, s / along], [q[0] / along, s / along], [q[0] / along, (s + l) / along], [p[0] / along, (s + l) / along]] });
    }
    s += l;
  }
  return batch.build();
}

function bridge(parts, m, ring) {
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l > 0.3) parts.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, -(q[1] - p[1]) / l, (q[0] - p[0]) / l).box(m.stone, l + 0.3, 0.75, 0.4, 0, -0.39, 0);
  });
}

// Koyu gri çelik: direkler, kalın küpeşte ve çapraz çubuklar
function railing(parts, m, line) {
  line.slice(1).forEach((q, i) => {
    const p = line[i]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]); const n = Math.round(l / 2.2); const w = l / n;
    parts.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, -(q[1] - p[1]) / l, (q[0] - p[0]) / l).box(m.steel, l, 0.09, 0.13, 0, 1.05, 0).box(m.steel, l, 0.05, 0.05, 0, 0.86, 0).box(m.steel, l, 0.05, 0.05, 0, 0.14, 0);
    for (let k = 0; k <= n; k++) parts.box(m.steel, 0.09, 1.05, 0.09, -l / 2 + k * w, 0.52, 0);
    for (let k = 0; k < n; k++) for (const s of [-1, 1]) parts.add(m.steel, new THREE.BoxGeometry(Math.hypot(w, 0.72), 0.03, 0.03).rotateZ(s * Math.atan2(0.72, w)).translate(-l / 2 + (k + 0.5) * w, 0.5, 0));
  });
}

export function buildModau({ line, half, bridge: ring }, snow) {
  const m = { bank: snowed(new THREE.MeshStandardMaterial({ map: grass(), roughness: 1, side: THREE.DoubleSide }), snow), water: new THREE.MeshStandardMaterial({ map: ripples(), roughness: 0.12, side: THREE.DoubleSide }), stone: std(0x8d877b), steel: std(0x4d5557, 0.55, 0.4) };
  const parts = new Parts();
  bridge(parts, m, ring);
  RAILS.forEach((r) => railing(parts, m, r));
  const group = parts.build();
  const bank = new THREE.Mesh(sweep(line, [[-half - 0.3, -0.03], [-half + 0.1, -0.12], [-2.6, BED], [2.6, BED], [half - 0.1, -0.12], [half + 0.3, -0.03]], 3), m.bank); bank.receiveShadow = true;
  group.add(bank, new THREE.Mesh(sweep(line, [[-3, SURFACE], [3, SURFACE]], 4), m.water));
  return { group, setLamps() {}, update(clock) { m.water.map.offset.y = -(clock * FLOW) % 1; } };
}
