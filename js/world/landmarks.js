import * as THREE from 'three';
import { buildCastle, GATE } from './castle.js';
import { buildFuel } from './fuel.js';
import { buildLuisenplatz } from './luisenplatz.js';
import { facade, hipLayer, speckle, std, stones, wall } from './masonry.js';
import { buildPavilion } from './pavilion.js';
import { Parts } from './parts.js';
import { buildCourts } from './courts.js';
import { buildQuarter } from './quarter.js';
import { textTexture } from './text.js';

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

function gableRoof(w, d, y0, y1) {
  const shape = new THREE.Shape([[-d / 2, y0], [0, y1], [d / 2, y0], [d / 2, y0 - 0.35], [0, y1 - 0.5], [-d / 2, y0 - 0.35]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
}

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

const GATE_HALF = 2.9; // metre
function segment(parts, stone, p, q) {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  parts.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, (q[1] - p[1]) / l, -(q[0] - p[0]) / l).box(stone, l + 0.3, 1, 0.38, 0, 0.5, 0).box(stone, l + 0.36, 0.12, 0.5, 0, 1.05, 0);
}

function lowWalls(lines) {
  const parts = new Parts(); const stone = std(0x7d5548, 0.95);
  lines.forEach((line) => line.slice(1).forEach((q, i) => {
    const p = line[i]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 0.3) return;
    if (Math.hypot(p[0] - GATE[0], p[1] - GATE[1]) < 0.5) { // batı kapısının önünde duvar açılır
      const cut = GATE_HALF / l;
      if (cut < 1) segment(parts, stone, [p[0] + (q[0] - p[0]) * cut, p[1] + (q[1] - p[1]) * cut], q);
      return;
    }
    segment(parts, stone, p, q);
  }));
  return parts.build();
}

// Hattın iki ucundaki yapılar haritadaki kaba kütleler yerine elle biçimlendirilir
export function buildLandmarks(map) {
  const group = new THREE.Group(); const lit = [];
  const fuel = buildFuel(map.fuel);
  const pavilion = buildPavilion(map.pavilion, lit);
  const palace = buildCastle(map.landmarks.castle, lit);
  group.add(station(map.landmarks.station, lit), palace.group, fuel.group, pavilion, buildQuarter(map.quarter), buildCourts(map.courts), buildLuisenplatz(map.square, map.monument, lit), lowWalls(map.lowWalls));
  const bare = palace.slate.color.clone();
  return {
    group,
    setConditions(level, snow) { fuel.setLamps(level); lit.forEach((m) => { m.emissiveIntensity = level * 0.5; }); palace.slate.color.copy(bare).lerp(new THREE.Color(0xccd6e2), snow * 0.8); },
  };
}
