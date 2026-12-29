// Hauptbahnhof'un demiryolu sahası: raylar sokağın 6,5 m altındadır; Rheinstraße ve Dornheimer Weg üstünden köprüyle geçer.
// Yüzeylerin üçgenlerini ve kotları tools/railway.py hesaplar.
import * as THREE from 'three';
import { Batch, flatPolygon, hash, signedArea } from './geo.js';
import { stones, speckle, std } from './masonry.js';
import { Parts } from './parts.js';
import { snowed } from './snowed.js';
import { textTexture } from './text.js';

export const GIRDER = 1.1; // metre; köprü kirişinin yüksekliği
const BOTTOM = -6.5; // iki köprünün altındaki ray tabanı
const WIRE = 5; // temas telinin raydan yüksekliği; kirişin altından geçer
const PLATFORM = 0.76;
const [GAUGE, SLEEPER, BED_BELOW] = [1.5, 2.7, 0.12];
const [PANEL, PARAPET, FENCE, TRUSS] = [1.25, 1.1, 1.3, 2.4]; // yükseklikler
const STEEP = 0.5; // normali bundan yatık yüzey duvardır
const MAST = { height: 7.2, arm: 5.7, reach: 2.7 };

const tiled = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
const ashlar = () => tiled(textTexture(512, 512, (c, w, h) => { c.fillStyle = '#6b5d50'; c.fillRect(0, 0, w, h); speckle(c, w, h, 900, 0.035); stones(c, w, h, 64); }));
const slope = () => tiled(textTexture(256, 256, (c, w, h) => {
  c.fillStyle = '#4a5633'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) { c.fillStyle = ['#5d6c38', '#3d4a26', '#7a6d40', '#56602f'][Math.floor(hash(i * 1.7) * 4)]; c.fillRect(hash(i * 2.3) * w, hash(i * 4.1) * h, 2 + hash(i) * 4, 5 + hash(i * 5.3) * 7); }
}));
// Kahverengi demiryolu çakılı; traversler aynı çakılın içinde yatar
const GRAVEL = ['#6f6256', '#83766a', '#5a4e44', '#75695f', '#91867a', '#4d433b'];
const gravel = (c, w, h) => {
  c.fillStyle = '#665a4f'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 14; i++) { c.fillStyle = GRAVEL[Math.floor(hash(i * 1.9) * GRAVEL.length)]; c.fillRect(hash(i * 3.1) * w, hash(i * 5.7) * h, 2 + hash(i * 7.3) * 5, 2 + hash(i * 2.7) * 4); }
};
const ballast = () => tiled(textTexture(512, 512, gravel));
const sleepers = () => tiled(textTexture(512, 128, (c, w, h) => { gravel(c, w, h); c.fillStyle = 'rgba(30,24,20,.45)'; c.fillRect(26, 42, w - 52, 50); c.fillStyle = '#7d756a'; c.fillRect(26, 38, w - 52, 46); }));
const panels = () => tiled(textTexture(256, 128, (c, w, h) => {
  c.fillStyle = '#8d9290'; c.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) { c.fillStyle = 'rgba(35,38,38,.42)'; c.fillRect(x, 0, 2, h); }
  c.fillStyle = '#6d7371'; c.fillRect(0, 0, 14, h); c.fillRect(0, 0, w, 8); c.fillRect(0, h - 10, w, 10);
}));
const open = (draw, size = 128) => tiled(textTexture(size, size, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = c.fillStyle = '#59605f'; draw(c, w, h); }));
const bars = () => open((c, w, h) => { for (let x = 4; x < w; x += 16) c.fillRect(x, 0, 5, h); c.fillRect(0, 4, w, 8); c.fillRect(0, h - 22, w, 8); });
const lattice = () => open((c, w, h) => { c.fillRect(0, 0, w, 16); c.fillRect(0, h - 16, w, 16); c.fillRect(0, 0, 11, h); c.lineWidth = 10; c.beginPath(); c.moveTo(0, h); c.lineTo(w / 2, 0); c.lineTo(w, h); c.stroke(); }, 256);

// Üçgenleri dikliğine göre iki yığına dağıtır: yatık olan `soft`, dik olan `hard`
function pour({ v, i }, soft, hard, scale) {
  const at = (k) => new THREE.Vector3(v[k * 3], v[k * 3 + 1], v[k * 3 + 2]);
  for (let t = 0; t < i.length; t += 3) {
    let points = [at(i[t]), at(i[t + 1]), at(i[t + 2])];
    const n = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize();
    if (n.y < 0) { points = [points[0], points[2], points[1]]; n.negate(); }
    const isWall = n.y < STEEP; const batch = isWall ? hard : soft;
    const along = Math.abs(n.x) > Math.abs(n.z) ? 'z' : 'x';
    batch.index.push(...points.map((p) => batch.vertex({ position: p.toArray(), normal: n.toArray(), uv: isWall ? [p[along] / 4, p.y / 4] : [p.x / scale, p.z / scale] })));
  }
}

// Kotlu çizgi boyunca yatay şerit; dokunun boyu çizgi boyunca `length` metredir
function strip(batch, line, off, width, lift, length) {
  let [s, last] = [0, null];
  line.forEach((p, k) => {
    const [a, b] = [line[Math.max(0, k - 1)], line[Math.min(line.length - 1, k + 1)]];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    if (k) s += Math.hypot(p[0] - line[k - 1][0], p[2] - line[k - 1][2]);
    const pair = [-1, 1].map((side) => {
      const o = off + (side * width) / 2;
      return batch.vertex({ position: [p[0] - ((b[2] - a[2]) / l) * o, p[1] + lift, p[2] + ((b[0] - a[0]) / l) * o], normal: [0, 1, 0], uv: [(side + 1) / 2, s / length] });
    });
    if (last) batch.index.push(last[0], last[1], pair[0], last[1], pair[1], pair[0]);
    last = pair;
  });
}

// Plandaki çizgi boyunca dik yüzey
function screen(batch, line, from, to, length) {
  let s = 0;
  line.slice(1).forEach((q, k) => {
    const p = line[k]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 0.01) return;
    const [u, v] = [s / length, (s + l) / length]; const tall = (to - from) / length;
    const top = batch.isFitted ? 1 : tall;
    batch.quad([[p[0], from, p[1]], [q[0], from, q[1]], [q[0], to, q[1]], [p[0], to, p[1]]], [-(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l], { uv: [[u, 0], [v, 0], [v, top], [u, top]] });
    s += l;
  });
}

const segments = (line) => line.slice(1).map((q, k) => { const p = line[k]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return { x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, l, nx: -(q[1] - p[1]) / l, nz: (q[0] - p[0]) / l }; });

// Rheinstraße köprüsünün köşesindeki taş kaide ve üstündeki küre
function pedestal(parts, stone, [x, z], { nx, nz }) {
  parts.at(x, 0, z, nx, nz).box(stone, 1.5, 0.35, 1.5, 0, 0.17, 0).box(stone, 1.2, 1.75, 1.2, 0, 1.2, 0).box(stone, 1.55, 0.22, 1.55, 0, 2.15, 0).box(stone, 0.7, 0.2, 0.7, 0, 2.35, 0)
    .add(stone, new THREE.SphereGeometry(0.58, 18, 12).translate(0, 2.98, 0));
}

function bridge(batches, parts, m, { name, r, sides, piers }) {
  const isStreet = name === 'Rheinstraße';
  flatPolygon(batches.under, [r], -GIRDER, (x, z) => ({ uv: [x / 4, z / 4] }));
  sides.forEach((side) => {
    screen(batches.girder, side, -GIRDER, 0.12, 4);
    screen(isStreet ? batches.panel : batches.truss, side, 0.1, isStreet ? PANEL : TRUSS, isStreet ? 2.5 : 4);
    segments(side).forEach(({ x, z, l, nx, nz }) => { parts.at(x, 0, z, nx, nz).box(m.steel, l, 0.09, 0.12, 0, (isStreet ? PANEL : TRUSS) + 0.04, 0).box(m.steel, l, 0.1, 0.3, 0, -GIRDER + 0.05, 0); });
    if (isStreet) { const ends = segments(side); pedestal(parts, m.block, side[0], ends[0]); pedestal(parts, m.block, side.at(-1), ends.at(-1)); }
  });
  piers.forEach(([x, z, dx, dz]) => parts.at(x, BOTTOM, z, dx, dz).box(m.block, 1, -GIRDER - BOTTOM, 4.6, 0, (-GIRDER - BOTTOM) / 2, 0));
}

// Kafes direk ve iki yana uzanan konsol
function mast(parts, steel, [x, y, z]) {
  const { height, arm, reach } = MAST;
  parts.at(x, y, z, 0, 1);
  [-0.2, 0.2].forEach((o) => parts.box(steel, 0.09, height, 0.24, o, height / 2, 0));
  for (let k = 0.6; k < height; k += 0.8) parts.box(steel, 0.4, 0.06, 0.06, 0, k, 0);
  parts.box(steel, reach * 2, 0.07, 0.07, 0, arm, 0).box(steel, reach * 2, 0.05, 0.05, 0, arm + 0.7, 0);
}

function platforms(batches, list) {
  list.forEach(({ r, y }) => {
    const top = y + PLATFORM; const ring = signedArea(r) > 0 ? [...r].reverse() : r;
    flatPolygon(batches.platform, [r], top, (x, z) => ({ uv: [x / 4, z / 4] }));
    screen(batches.girder, [...ring, ring[0]], y, top, 4);
  });
}

function wires(rails) {
  const points = rails.flatMap((line) => line.slice(1).flatMap((q, k) => { const p = line[k]; return [p[0], p[1] + WIRE, p[2], q[0], q[1] + WIRE, q[2]]; }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x15181c, transparent: true, opacity: 0.7 }));
}

function materials(textures, snow) {
  const both = { side: THREE.DoubleSide }; const cut = { ...both, alphaTest: 0.4 };
  return {
    ballast: snowed(std(0xffffff, 0.96, { map: ballast() }), snow, 0.7), bank: snowed(std(0xffffff, 1, { map: slope() }), snow), stone: std(0xffffff, 0.95, { map: ashlar(), ...both }),
    bed: snowed(std(0xffffff, 0.95, { map: sleepers() }), snow, 0.5), rail: std(0x8d8078, 0.4, { metalness: 0.75 }), platform: snowed(std(0xb9b1a6, 0.85, { map: textures.paving }), snow),
    girder: std(0x77736b, 0.9, both), under: std(0x55534e, 0.95, both), panel: std(0xffffff, 0.6, { map: panels(), ...both }), fence: std(0xffffff, 0.6, { map: bars(), ...cut }), truss: std(0xffffff, 0.6, { map: lattice(), ...cut }),
    steel: std(0x59605f, 0.5, { metalness: 0.4 }), block: std(0x72604f, 0.95),
  };
}

export function buildRailway(railway, textures, snow) {
  const m = materials(textures, snow); const parts = new Parts();
  const batches = Object.fromEntries(['ballast', 'bank', 'stone', 'bed', 'rail', 'platform', 'girder', 'under', 'panel', 'fence', 'truss'].map((k) => [k, new Batch({ uv: 2 })]));
  ['panel', 'fence', 'truss'].forEach((k) => { batches[k].isFitted = true; }); // dokunun boyu yüzeyin yüksekliğine oturur
  pour(railway.floor, batches.ballast, batches.stone, 3);
  pour(railway.bank, batches.bank, batches.stone, 3);
  railway.rails.forEach((line) => {
    strip(batches.bed, line, 0, SLEEPER, -BED_BELOW, 0.65);
    [-GAUGE / 2, GAUGE / 2].forEach((o) => strip(batches.rail, line, o, 0.08, 0, 1));
  });
  platforms(batches, railway.platforms);
  railway.decks.forEach((deck) => bridge(batches, parts, m, deck));
  railway.parapet.forEach((line) => segments(line).forEach(({ x, z, l, nx, nz }) => parts.at(x, 0, z, nx, nz).box(m.block, l + 0.1, PARAPET, 0.45, 0, PARAPET / 2, 0).box(m.block, l + 0.15, 0.14, 0.62, 0, PARAPET + 0.07, 0)));
  railway.fence.forEach((line) => screen(batches.fence, line, 0, FENCE, 1.3));
  railway.masts.forEach((p) => mast(parts, m.steel, p));
  railway.posts.forEach(([x, z, from, to]) => parts.at(x, from, z, 0, 1).tube(m.steel, 0.11, to - from, 0, 0, 0, 8));
  const group = parts.build();
  Object.entries(batches).forEach(([name, batch]) => { const mesh = Object.assign(new THREE.Mesh(batch.build(), m[name]), { name: `railway_${name}` }); mesh.receiveShadow = true; mesh.castShadow = ['girder', 'panel', 'truss', 'under'].includes(name); group.add(mesh); });
  group.add(wires(railway.rails));
  return { group, setLamps() {} };
}
