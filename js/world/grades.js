// Griesheim yolundaki köprüler: tramvayın altından geçen iki otoyol, üstünden geçen A 672, bağlantı kolu ve Eifelring.
// Kesitleri tools/west.py hesaplar: [x, z, kot, sağa birim x, z, yarı en, sol etek, sağ etek, köprüde mi]
import * as THREE from 'three';
import { Batch, hash } from './geo.js';
import { Parts } from './parts.js';
import { snowed } from './snowed.js';
import { textTexture } from './text.js';

const SLAB = 0.75; // metre; üst köprünün tabla kalınlığı, altında havai tele yer kalır
const GIRDER = 1.1; // tramvayın geçtiği köprünün kiriş yüksekliği
const STEEP = 0.7; // şevin eni kotunun bu katından azsa istinat duvarıdır
const RAIL = 1.05; // korkuluk yüksekliği
const DASH = [6, 12]; // şerit çizgisi ve aralığı, metre
const [LINE_LIFT, LANE, STRIP] = [0.02, 3.6, 1.6];
const std = (color, roughness = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide, ...extra });

const grass = () => {
  const t = textTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#4a5633'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) { c.fillStyle = ['#5d6c38', '#3d4a26', '#7a6d40', '#6a6236'][Math.floor(hash(i * 1.3) * 4)]; c.fillRect(hash(i * 2.9) * w, hash(i * 4.7) * h, 2 + hash(i) * 4, 5 + hash(i * 6.1) * 7); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

// Kesitin sağa kaymış noktası
const at = ([x, z, y, rx, rz], off, height = y) => [x + rx * off, height, z + rz * off];

// Ardışık iki kesit arasındaki yüzey; yatay yüzey hep yukarı bakar
function face(batch, a, b, c, d, scale) {
  const [p, q, r, s] = [a, b, c, d].map((v) => new THREE.Vector3(...v));
  const n = q.clone().sub(p).cross(s.clone().sub(p));
  if (n.lengthSq() < 1e-8) return;
  n.normalize();
  const points = n.y < -0.2 ? [s, r, q, p] : [p, q, r, s];
  if (n.y < -0.2) n.negate();
  const isWall = Math.abs(n.y) < 0.3;
  batch.quad(points.map((v) => v.toArray()), n.toArray(), { uv: points.map((v) => (isWall ? [(v.x + v.z) / scale, v.y / scale] : [v.x / scale, v.z / scale])) });
}

// Otoyolların ufuk düzleminde açtığı çukurlar: düzlem 0,4 m aşağıdadır, daha sığ yerde açılmaz
export const trenches = (grades) => grades.map(({ rows }) => rows.filter((r) => r[2] < -0.4)).filter((rows) => rows.length > 2).map((rows) => {
  const side = (s, k) => rows.map((r) => { const [x, , z] = at(r, s * (r[5] + r[k])); return [x, z]; });
  return [...side(-1, 6), ...side(1, 7).reverse()];
});

const pairs = (rows) => rows.slice(1).map((q, i) => [rows[i], q]);

function surface(batches, rows) {
  pairs(rows).forEach(([p, q]) => {
    face(batches.road, at(p, -p[5]), at(p, p[5]), at(q, q[5]), at(q, -q[5]), 9);
    if (p[8] && q[8]) return;
    [[-1, 6], [1, 7]].forEach(([s, k]) => face(Math.max(p[k], q[k]) < Math.abs(p[2]) * STEEP ? batches.stone : batches.bank, at(p, s * p[5]), at(p, s * (p[5] + p[k]), 0), at(q, s * (q[5] + q[k]), 0), at(q, s * q[5]), 3));
  });
}

// Üst köprünün tablası, uçlarındaki dayanak duvarları
function deckOver(batches, rows) {
  pairs(rows).forEach(([p, q]) => {
    if (p[8] !== q[8]) { const r = p[8] ? q : p; face(batches.stone, at(r, -r[5]), at(r, r[5]), at(r, r[5], 0), at(r, -r[5], 0), 4); }
    if (!p[8] || !q[8]) return;
    [-1, 1].forEach((s) => face(batches.stone, at(p, s * p[5]), at(q, s * q[5]), at(q, s * q[5], q[2] - SLAB), at(p, s * p[5], p[2] - SLAB), 4));
    face(batches.under, at(p, -p[5], p[2] - SLAB), at(p, p[5], p[2] - SLAB), at(q, q[5], q[2] - SLAB), at(q, -q[5], q[2] - SLAB), 4);
  });
}

const middle = (rows) => rows.reduce((a, b) => (Math.abs(b[2]) > Math.abs(a[2]) ? b : a));

// Kenardaki çelik korkuluk: a ile b arasında, y kotunda
function railing(parts, material, a, b, y) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l < 0.6) return;
  parts.at((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, -(b[1] - a[1]) / l, (b[0] - a[0]) / l).box(material, l, 0.07, 0.1, 0, RAIL, 0).box(material, l, 0.04, 0.04, 0, RAIL / 2, 0);
  const n = Math.max(1, Math.round(l / 2.5));
  for (let k = 0; k <= n; k++) parts.box(material, 0.07, RAIL, 0.07, -l / 2 + (k * l) / n, RAIL / 2, 0);
}

// Tramvayın ve caddenin geçtiği köprü: kirişin yan yüzü ve korkuluk
function deckUnder(batches, parts, m, { deck, rows }) {
  const low = middle(rows)[2];
  const isOverRoad = ([x, z]) => rows.some((r) => Math.hypot(r[0] - x, r[1] - z) < r[5] + 14 && Math.abs((x - r[0]) * r[4] - (z - r[1]) * r[3]) < 5 && Math.abs((x - r[0]) * r[3] + (z - r[1]) * r[4]) < r[5] + 9);
  deck.forEach((p, i) => {
    const q = deck[(i + 1) % deck.length];
    if (!isOverRoad([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])) return;
    face(batches.stone, [p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], -GIRDER, q[1]], [p[0], -GIRDER, p[1]], 4);
    const along = rows.reduce((a, r) => (Math.hypot(r[0] - p[0], r[1] - p[1]) < Math.hypot(a[0] - p[0], a[1] - p[1]) ? r : a));
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const isAcross = Math.abs(((q[0] - p[0]) * along[3] + (q[1] - p[1]) * along[4]) / l) > 0.7; // korkuluk yalnız otoyolu aşan kenarda
    if (isAcross) railing(parts, m.steel, p, q, 0);
  });
  return low;
}

// Kesik şerit çizgileri; ortadaki refüjde çelik bariyer
function markings(batch, parts, m, { rows, isFast }) {
  let s = 0;
  pairs(rows).forEach(([p, q]) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const half = p[5] - STRIP;
    const [y0, y1] = [p[2] + LINE_LIFT, q[2] + LINE_LIFT];
    const stripe = (off, width = 0.14) => face(batch, at(p, off - width / 2, y0), at(p, off + width / 2, y0), at(q, off + width / 2, y1), at(q, off - width / 2, y1), 4);
    [-half, half].forEach((o) => stripe(o));
    if (s % (DASH[0] + DASH[1]) < DASH[0]) for (let o = LANE; o < half - 1.5; o += LANE) if (isFast) { stripe(half - o); stripe(o - half); } else if (Math.abs(o - half) < 1) stripe(0);
    if (isFast) parts.at((p[0] + q[0]) / 2, (p[2] + q[2]) / 2, (p[1] + q[1]) / 2, -(q[1] - p[1]) / l, (q[0] - p[0]) / l).box(m.steel, l + 0.05, 0.3, 0.12, 0, 0.62, 0).box(m.steel, 0.1, 0.62, 0.08, 0, 0.31, 0);
    s += l;
  });
}

function piers(parts, m, { piers: spots, rows }) {
  const { 2: y } = middle(rows);
  const [from, to] = y > 0 ? [0, y - SLAB] : [y, -GIRDER];
  spots.forEach(([x, z, rx, rz]) => parts.at(x, from, z, -rz, rx).box(m.stone, y > 0 ? 1.1 : 1, to - from, y > 0 ? 1.1 : 5, 0, (to - from) / 2, 0));
}

export function buildGrades(grades, textures, snow) {
  const m = {
    road: snowed(std(0x8b8d90, 0.88, { map: textures.asphalt }), snow, 0.5), bank: snowed(std(0xffffff, 1, { map: grass() }), snow),
    stone: std(0x9b9a94, 0.9), under: std(0x6f6f6b, 0.95), line: std(0xdedfdc, 0.7), steel: std(0x7c858a, 0.45, { metalness: 0.5 }),
  };
  const batches = Object.fromEntries(['road', 'bank', 'stone', 'under', 'line'].map((k) => [k, new Batch({ uv: 2 })]));
  const parts = new Parts();
  grades.map((g) => ({ ...g, isFast: g.name.startsWith('A ') })).forEach((g) => {
    surface(batches, g.rows);
    markings(batches.line, parts, m, g);
    piers(parts, m, g);
    if (g.deck.length) { deckUnder(batches, parts, m, g); return; }
    deckOver(batches, g.rows);
    pairs(g.rows).filter(([p, q]) => p[2] > 1.5 && q[2] > 1.5).forEach(([p, q]) => [-1, 1].forEach((s) => {
      const [a, b] = [at(p, s * (p[5] - 0.2)), at(q, s * (q[5] - 0.2))];
      railing(parts, m.steel, [a[0], a[2]], [b[0], b[2]], (p[2] + q[2]) / 2);
    }));
  });
  const group = parts.build();
  Object.entries(batches).forEach(([name, batch]) => { const mesh = new THREE.Mesh(batch.build(), m[name]); mesh.receiveShadow = true; mesh.castShadow = name === 'road' || name === 'stone'; group.add(mesh); });
  return { group, setLamps() {} };
}
