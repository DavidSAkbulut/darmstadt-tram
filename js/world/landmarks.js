import * as THREE from 'three';
import { signedArea } from './geo.js';
import { Parts } from './parts.js';
import { FONT, textTexture } from './text.js';

const std = (color, roughness = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

// Cephe dokusu ve yalnız camların geceleri ışıdığı ikinci doku. draw(c, pane) camları pane ile çizer.
function facade(width, height, draw, repeat = false) {
  const panes = [];
  const map = textTexture(width, height, (c) => draw(c, (x, y, w, h) => { c.fillStyle = '#232c33'; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(150,175,190,.22)'; c.fillRect(x, y, w, h * 0.45); panes.push([x, y, w, h]); }));
  const glow = textTexture(width, height, (c) => { c.fillStyle = '#000'; c.fillRect(0, 0, width, height); panes.forEach(([x, y, w, h], i) => { c.fillStyle = i % 5 === 3 ? '#1a130a' : '#ffc98a'; c.fillRect(x, y, w, h); }); });
  if (repeat) [map, glow].forEach((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
  return std(0xffffff, 0.85, { map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0 });
}

const speckle = (c, w, h, n, alpha) => { for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? `rgba(40,34,24,${alpha})` : `rgba(255,246,225,${alpha})`; c.fillRect((i * 97.3) % w, (i * 61.7) % h, 6 + (i % 5) * 7, 3 + (i % 3) * 4); } };
const stones = (c, w, h, course) => { c.strokeStyle = 'rgba(60,50,34,.28)'; c.lineWidth = 1.5; for (let y = 0, k = 0; y < h; y += course, k++) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); for (let x = (k % 2) * course; x < w; x += course * 2.1) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + course); c.stroke(); } } };
const clockFace = (c, x, y, r) => { c.fillStyle = '#f3f1e8'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = '#1c1c1c'; c.lineWidth = r * 0.1; c.stroke(); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - r * 0.72); c.moveTo(x, y); c.lineTo(x + r * 0.5, y + r * 0.2); c.stroke(); };

// ---- Hauptbahnhof (Friedrich Pützer, 1912): kumtaşı orta köşk, kemerli büyük pencere, koyu mansart çatı ----
const SAND = '#8f8370';
const DARK_SAND = '#6b6151';
// Kanatlar: üçerli dar, uzun pencereler (512 px = 7 m genişlik, 10,2 m yükseklik)
const stationWing = () => facade(512, 512, (c, pane) => {
  c.fillStyle = SAND; c.fillRect(0, 0, 512, 512); speckle(c, 512, 512, 160, 0.06); stones(c, 512, 512, 30);
  c.fillStyle = DARK_SAND; c.fillRect(0, 0, 512, 16); c.fillRect(96, 44, 320, 240);
  for (let i = 0; i < 3; i++) { const x = 108 + i * 104; pane(x, 56, 88, 220); c.fillStyle = '#b9ad93'; for (let k = 1; k < 4; k++) c.fillRect(x + k * 22, 56, 3, 220); for (let k = 1; k < 8; k++) c.fillRect(x, 56 + k * 28, 88, 2.5); }
}, true);
// Alçak ön kat: dörtlü, beyaz bölmeli küçük pencereler
const stationBase = () => facade(512, 320, (c, pane) => {
  c.fillStyle = '#8d8981'; c.fillRect(0, 0, 512, 320); speckle(c, 512, 320, 160, 0.09); stones(c, 512, 320, 34); c.fillStyle = '#7b776f'; c.fillRect(0, 0, 512, 40);
  for (let i = 0; i < 4; i++) { const x = 64 + i * 100; c.fillStyle = '#6d6961'; c.fillRect(x - 5, 72, 82, 148); pane(x, 78, 72, 136); c.fillStyle = '#e6e3d9'; for (let k = 0; k <= 4; k++) c.fillRect(x + k * 17, 78, 4, 136); for (let k = 0; k <= 5; k++) c.fillRect(x, 78 + k * 26.4, 72, 4); }
}, true);
// Orta köşk: basık kemerli, yedi gözlü pencere; üstte oluklu alın, köşelerde kabartma (24 m x 15,2 m)
const stationFront = () => facade(1536, 973, (c, pane) => {
  const [W, H] = [1536, 973];
  c.fillStyle = SAND; c.fillRect(0, 0, W, H); speckle(c, W, H, 420, 0.06); stones(c, W, H, 38);
  c.fillStyle = 'rgba(48,40,28,.42)'; for (let x = 318; x < 1230; x += 36) c.fillRect(x, 24, 13, 330);
  c.fillStyle = '#a89c86'; c.fillRect(0, 0, W, 20);
  const arch = (r, top) => { c.beginPath(); c.moveTo(768 - r, H); c.lineTo(768 - r, 330); c.quadraticCurveTo(768 - r * 0.62, top, 768, top); c.quadraticCurveTo(768 + r * 0.62, top, 768 + r, 330); c.lineTo(768 + r, H); c.closePath(); };
  c.fillStyle = DARK_SAND; arch(462, 128); c.fill(); c.save(); arch(436, 158); c.clip();
  const step = 872 / 7;
  for (let i = 0; i < 7; i++) {
    const x = 332 + i * step;
    pane(x + 12, 150, step - 24, 366); pane(x + 20, 566, step - 40, 100);
    c.fillStyle = '#b8ac92'; for (let k = 1; k < 4; k++) c.fillRect(x + 12 + (k * (step - 24)) / 4, 150, 3, 366); for (let k = 1; k < 11; k++) c.fillRect(x + 12, 150 + k * 34, step - 24, 3);
    c.fillStyle = '#e6e3d9'; for (let k = 1; k < 4; k++) c.fillRect(x + 20 + (k * (step - 40)) / 4, 566, 3, 100); c.fillRect(x + 20, 616, step - 40, 3);
    c.fillStyle = '#7d725e'; c.fillRect(x - 10, 150, 20, 540);
  }
  c.restore(); c.fillStyle = SAND; c.fillRect(306, 690, 924, H);
  // köşe kabartmaları
  for (const x of [150, W - 150]) { c.fillStyle = '#a0947d'; c.fillRect(x - 74, 80, 148, 210); c.fillStyle = DARK_SAND; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(x - 40 + (i % 3) * 38, 118 + Math.floor(i / 3) * 58, 13, 25, (i * 0.7) % 1.4, 0, 7); c.fill(); } c.fillRect(x - 82, 292, 164, 16); }
  clockFace(c, 768, 356, 46);
});
// Kanadın yan yüzü: düz taş, üstte beyaz üçgen alınlık
const stationGable = () => facade(512, 512, (c) => {
  c.fillStyle = SAND; c.fillRect(0, 0, 512, 512); speckle(c, 512, 512, 200, 0.06); stones(c, 512, 512, 24);
  c.fillStyle = '#dcdad3'; c.beginPath(); c.moveTo(0, 190); c.lineTo(256, 0); c.lineTo(512, 190); c.fill();
  c.fillStyle = '#8b8779'; c.fillRect(0, 186, 512, 12);
});
const tiles = () => {
  const map = textTexture(128, 128, (c) => { c.fillStyle = '#3d3f43'; c.fillRect(0, 0, 128, 128); for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) { c.fillStyle = `rgba(${(x * 7 + y * 3) % 2 ? '255,255,255,.05' : '0,0,0,.14'})`; c.fillRect(x * 26, y * 32, 25, 30); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(x * 26, y * 32 + 28, 26, 4); c.fillRect(x * 26 + 24, y * 32, 2, 32); } });
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(0.7, 0.7);
  return map;
};

// Dört köşesi içeri çekilen çatı katmanı (mansart)
function hipLayer(w0, d0, y0, w1, d1, y1) {
  const at = (w, d, y) => [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, z]) => new THREE.Vector3(x / 2, y, z / 2));
  const [a, b] = [at(w0, d0, y0), at(w1, d1, y1)];
  const p = a.flatMap((v, i) => { const j = (i + 1) % 4; return [v, b[i], a[j], a[j], b[i], b[j]]; });
  const g = new THREE.BufferGeometry().setFromPoints(p);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(p.flatMap((v) => [v.x, v.y]), 2));
  g.computeVertexNormals();
  return g;
}

function gableRoof(w, d, y0, y1) {
  const shape = new THREE.Shape([[-d / 2, y0], [0, y1], [d / 2, y0], [d / 2, y0 - 0.35], [0, y1 - 0.5], [-d / 2, y0 - 0.35]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
}

const wall = (w, h, u, v) => { const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v); return g; };

function gableWall(depth, eave, ridge) {
  const shape = new THREE.Shape([[-depth / 2, 0], [depth / 2, 0], [depth / 2, eave], [0, ridge], [-depth / 2, eave]].map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ShapeGeometry(shape); const [p, uv] = [g.attributes.position, g.attributes.uv];
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / depth + 0.5, p.getY(i) / ridge);
  return g;
}

function station(ring, lit) {
  const [a, b] = [[-784, -101.6], [-778.4, -28.6]]; // meydana bakan cephe hattı
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [nx, nz] = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
  const [parts, roof, stone, base, front, gable] = [new Parts(), std(0xffffff, 0.75, { map: tiles(), side: THREE.DoubleSide }), std(0x8b806c), stationBase(), stationFront(), stationGable()];
  const wing = stationWing();
  lit.push(wing, base, front, gable);
  const [EAVE, RIDGE, DEPTH, HALL] = [10.2, 15.6, 17, 24];
  parts.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, nx, nz);
  const side = (length - HALL) / 2;
  for (const s of [-1, 1]) {
    const x = s * (HALL + side) / 2;
    parts.add(wing, wall(side, EAVE, Math.round(side / 7), 1).translate(x, 0, 0)).add(gable, gableWall(DEPTH, EAVE, RIDGE - 0.4).rotateY((s * Math.PI) / 2).translate(s * length / 2, 0, -DEPTH / 2));
    parts.box(base, side + 1.6, 4.3, 3.4, x + s * 0.8, 2.15, 1.7).box(stone, side + 1.8, 0.35, 3.7, x + s * 0.8, 4.4, 1.7);
  }
  parts.add(roof, gableRoof(length + 1.8, DEPTH + 2, EAVE, RIDGE).translate(0, 0, -DEPTH / 2));
  // orta köşk
  parts.add(front, wall(HALL, 15.2, 1, 1).translate(0, 0, 2.6));
  for (const s of [-1, 1]) parts.box(stone, 0.5, 15.2, 21, s * (HALL / 2 - 0.25), 7.6, -7.92);
  parts.box(stone, HALL + 1.6, 0.6, 23, 0, 15.4, -8);
  // kırıklı kırma çatı: etekte yatık, ortada dik, tepede yine yatık
  for (const [w0, d0, y0, w1, d1, y1] of [[HALL + 3, 24.6, 15.4, HALL - 0.6, 21, 17.2], [HALL - 0.6, 21, 17.2, HALL - 5.6, 16, 22.6], [HALL - 4.8, 16.8, 22.5, 9, 0.4, 26.6]]) parts.add(roof, hipLayer(w0, d0, y0, w1, d1, y1).translate(0, 0, -8));
  // giriş: camlı saçak ve yeşil kapılar
  const [green, pane] = [std(0x35564a, 0.5), std(0x7fae9c, 0.1, { transparent: true, opacity: 0.5 })];
  const doors = std(0x1d1a15, 0.3, { emissive: 0xffc98a, emissiveIntensity: 0 });
  lit.push(doors);
  parts.box(stone, HALL - 0.6, 4.3, 0.9, 0, 2.15, 3).box(stone, HALL - 0.2, 0.4, 1.3, 0, 4.4, 3.05).box(doors, 10.4, 3, 0.1, 0, 1.5, 3.46);
  for (let i = -4; i <= 4; i++) parts.box(green, i % 3 ? 0.16 : 0.5, 3, 0.16, i * 1.3, 1.5, 3.55);
  for (const s of [-1, 1]) parts.box(base, 4.4, 4.2, 0.1, s * 8.6, 2.1, 3.5);
  parts.box(green, 10.6, 0.2, 0.2, 0, 3.05, 3.55).box(pane, 13, 0.08, 3, 0, 4.0, 4.9).box(green, 13.2, 0.16, 0.12, 0, 4.0, 6.4);
  for (let i = -3; i <= 3; i++) parts.box(green, 0.09, 0.09, 3, i * 2.1, 3.92, 4.9);
  // arkadaki alçak yapı
  parts.frame.identity();
  const inner = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  parts.add(stone, new THREE.ExtrudeGeometry(inner, { depth: 6.4, bevelEnabled: false }).rotateX(-Math.PI / 2));
  return parts.build();
}

// ---- Residenzschloss, Marktplatz cephesi: açık sıva, kırmızı kumtaşı çerçeveler, arduvaz mansart ----
const PLASTER = '#d9d0bd';
const RED = '#9a6a59';
const castleFloor = (isGround) => facade(256, 320, (c, pane) => {
  c.fillStyle = PLASTER; c.fillRect(0, 0, 256, 320); speckle(c, 256, 320, 60, 0.05);
  const [x, y, w, h] = isGround ? [80, 92, 96, 160] : [76, 62, 104, 206];
  c.fillStyle = RED; c.fillRect(x - 20, y - 20, w + 40, h + 34); c.fillRect(x - 30, y + h + 12, w + 60, 12);
  if (!isGround) { c.fillRect(x - 30, y - 34, w + 60, 14); c.beginPath(); c.moveTo(x - 24, y - 32); c.lineTo(x + w / 2, y - 56); c.lineTo(x + w + 24, y - 32); c.fill(); }
  c.fillStyle = '#b98472'; c.fillRect(x - 12, y - 12, w + 24, h + 20);
  pane(x, y, w, h); c.fillStyle = '#ece8dc'; c.fillRect(x + w / 2 - 4, y, 8, h); for (let k = 0; k <= 5; k++) c.fillRect(x, y + (k * h) / 5 - 2, w, k % 5 ? 4 : 7); c.fillRect(x + w / 4, y, 3, h); c.fillRect(x + (w * 3) / 4, y, 3, h);
  if (isGround) { c.fillStyle = 'rgba(120,70,55,.9)'; c.fillRect(0, 282, 256, 38); }
}, true);
const portal = () => textTexture(512, 512, (c) => {
  c.fillStyle = RED; c.fillRect(0, 0, 512, 512); speckle(c, 512, 512, 160, 0.06); stones(c, 512, 512, 42);
  c.fillStyle = '#1b1714'; c.beginPath(); c.moveTo(156, 512); c.lineTo(156, 210); c.arc(256, 210, 100, Math.PI, 0); c.lineTo(356, 512); c.fill();
  c.fillStyle = '#c98a72'; for (const x of [70, 400]) c.fillRect(x, 70, 42, 442); c.fillRect(40, 40, 432, 34);
});

// Halkanın köşelerini içeri kaydırır; nokta sayısı değişmez
function inset(ring, d) {
  const n = ring.length; const sign = signedArea(ring) > 0 ? 1 : -1;
  const normal = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(-(q[1] - p[1]) / l) * sign, ((q[0] - p[0]) / l) * sign]; };
  return ring.map((p, i) => {
    const [a, b] = [normal(ring[(i + n - 1) % n], p), normal(p, ring[(i + 1) % n])];
    const k = Math.min(2, 1 / Math.max(0.35, (1 + a[0] * b[0] + a[1] * b[1]) / 2)) * d * 0.5;
    return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
  });
}

function castle({ r }, lit) {
  const ring = signedArea(r) > 0 ? r : [...r].reverse();
  const [FIRST, SECOND, EAVE] = [4.8, 9.9, 15];
  const [parts, ground, upper] = [new Parts(), castleFloor(true), castleFloor(false)];
  const [red, slate, white, dark] = [std(0x936353), std(0x3b4048, 0.6, { side: THREE.DoubleSide }), std(0xcfc8b8), std(0x1c2328, 0.2)];
  lit.push(ground, upper);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [nx, nz] = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
    const [x, z] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const n = Math.max(1, Math.round(l / 4.1));
    parts.at(x, 0, z, nx, nz).add(ground, wall(l, FIRST, n, 1)).add(upper, wall(l, SECOND - FIRST, n, 1).translate(0, FIRST, 0)).add(upper, wall(l, EAVE - SECOND, n, 1).translate(0, SECOND, 0));
    parts.box(red, l + 0.3, 0.28, 0.3, 0, FIRST, 0.08).box(red, l + 0.3, 0.2, 0.24, 0, SECOND, 0.06).box(red, l + 0.6, 0.55, 0.7, 0, EAVE - 0.1, 0.18).box(red, 0.95, EAVE, 0.22, -l / 2 + 0.45, EAVE / 2, 0.06);
    if (l > 5) parts.box(red, 0.95, EAVE, 0.22, l / 2 - 0.45, EAVE / 2, 0.06);
    // çatı pencereleri
    if (l > 11) for (let k = 0; k < Math.floor(l / 6.4); k++) { const at = (k + 0.5 - Math.floor(l / 6.4) / 2) * 6.4; parts.box(white, 1.5, 2, 1.7, at, EAVE + 1.7, -0.95).box(dark, 1, 1.4, 0.06, at, EAVE + 1.7, -0.08).box(slate, 1.8, 0.16, 2, at, EAVE + 2.78, -0.9); }
  });
  const rings = [[-0.35, EAVE + 0.2], [1.9, EAVE + 5], [5.2, EAVE + 7.2]].map(([d, y]) => inset(ring, d).map(([x, z]) => new THREE.Vector3(x, y, z)));
  const slope = [0, 1].flatMap((k) => rings[k].flatMap((v, i) => { const j = (i + 1) % ring.length; return [v, rings[k + 1][i], rings[k][j], rings[k][j], rings[k + 1][i], rings[k + 1][j]]; }));
  const cap = THREE.ShapeUtils.triangulateShape(rings[2].map((v) => new THREE.Vector2(v.x, v.z)), []).flatMap(([a, b, c]) => [rings[2][a], rings[2][c], rings[2][b]]);
  const g = new THREE.BufferGeometry().setFromPoints([...slope, ...cap]);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((slope.length + cap.length) * 2), 2)); g.computeVertexNormals();
  parts.frame.identity(); parts.add(slate, g);
  gate(parts, ring, { red, upper, slate, EAVE });
  return { group: parts.build(), slate };
}

// Marktplatz tarafındaki orta çıkıntı, kapı kemeri ve üçgen alınlık
function gate(parts, ring, { red, upper, slate, EAVE }) {
  const [p, q] = [ring.reduce((a, b) => (Math.hypot(b[0] - 1002.5, b[1] + 132.3) < Math.hypot(a[0] - 1002.5, a[1] + 132.3) ? b : a)), ring.reduce((a, b) => (Math.hypot(b[0] - 890.4, b[1] + 106.7) < Math.hypot(a[0] - 890.4, a[1] + 106.7) ? b : a))];
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const [ux, uz] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  const at = 0.47;
  const n = ux < 0 ? [uz, -ux] : [-uz, ux]; // güneye, meydana bakan yön
  const arch = std(0xffffff, 0.85, { map: portal() });
  parts.at(p[0] + (q[0] - p[0]) * at, 0, p[1] + (q[1] - p[1]) * at, n[0], n[1]);
  parts.box(red, 12, EAVE + 0.4, 1.1, 0, (EAVE + 0.4) / 2, 0.35).add(arch, new THREE.PlaneGeometry(7.4, 6.4).translate(0, 3.2, 0.93));
  parts.add(upper, wall(11, EAVE - 6.8, 3, 2).translate(0, 6.6, 0.92)).box(red, 12.6, 0.6, 1.5, 0, EAVE + 0.4, 0.4);
  const pediment = new THREE.Shape([new THREE.Vector2(-6.2, 0), new THREE.Vector2(6.2, 0), new THREE.Vector2(0, 3.4)]);
  parts.add(red, new THREE.ExtrudeGeometry(pediment, { depth: 0.8, bevelEnabled: false }).translate(0, EAVE + 0.7, 0.1)).box(slate, 0.3, 0.3, 4, 0, EAVE + 4, -1.6);
}

function lowWalls(lines) {
  const parts = new Parts(); const stone = std(0x7d5548, 0.95);
  lines.forEach((line) => line.slice(1).forEach((q, i) => {
    const p = line[i]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 0.3) return;
    parts.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, (q[1] - p[1]) / l, -(q[0] - p[0]) / l).box(stone, l + 0.3, 1, 0.38, 0, 0.5, 0).box(stone, l + 0.36, 0.12, 0.5, 0, 1.05, 0);
  }));
  return parts.build();
}

// Hattın iki ucundaki yapılar haritadaki kaba kütleler yerine elle biçimlendirilir
export function buildLandmarks(map) {
  const group = new THREE.Group(); const lit = [];
  const palace = castle(map.landmarks.castle, lit);
  group.add(station(map.landmarks.station, lit), palace.group, lowWalls(map.lowWalls));
  const bare = palace.slate.color.clone();
  return {
    group,
    setConditions(level, snow) { lit.forEach((m) => { m.emissiveIntensity = level * 1.1; }); palace.slate.color.copy(bare).lerp(new THREE.Color(0xccd6e2), snow * 0.8); },
  };
}
