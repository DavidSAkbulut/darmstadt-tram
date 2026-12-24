import * as THREE from 'three';
import { Batch, ribbon } from './geo.js';
import { decal } from './ground.js';
import { facade, speckle, std, stones } from './masonry.js';
import { Parts } from './parts.js';
import { FONT, textTexture } from './text.js';

// Luisenplatz: Ludwigsmonument, Luisencenter'in meydana bakan cephesi, yuvarlak bekleme köşkleri, çeşmeler, şemsiyeler
const FRONT = { west: [[650.4, -26.6], [676.6, -32.1]], east: [[682.4, -33.4], [699.9, -37.1]], tower: [679.4, -34.6], height: 17.6 };
const CREAM = 0xe9dfc4;
const PANELS = ['#e8c874', '#e6b9a0', '#4d8f96', '#f0dfb4', '#d9636b', '#e9cf94', '#7fb0a8', '#f3e6c9'];

const signText = (c, text, x, y, size, color, align = 'center') => { c.font = `700 ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(text, x, y); };
const cladding = (c, w, h) => { c.fillStyle = '#b7b9ba'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(60,66,70,.28)'; c.lineWidth = 1.5; for (let y = 0; y < h; y += 26) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } for (let x = 0; x < w; x += 104) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } };

// Ölçek: 58 piksel bir metre. Üstte pencere kuşağı, ortada beyaz bant, altta iki katlı vitrin.
const UPPER = [130, 390];
const BAND = [390, 545];
const windowRow = (c, pane, x0, x1, n, [y0, y1]) => { c.fillStyle = '#2c3236'; c.fillRect(x0, y0, x1 - x0, y1 - y0); const w = (x1 - x0) / n; for (let i = 0; i < n; i++) { pane(x0 + i * w + 7, y0 + 8, w - 14, (y1 - y0) * 0.68); pane(x0 + i * w + 7, y0 + (y1 - y0) * 0.75, w - 14, (y1 - y0) * 0.2); } };
const shopRow = (c, pane, x0, x1, n) => { c.fillStyle = '#4b5357'; c.fillRect(x0, 545, x1 - x0, 476); const w = (x1 - x0) / n; for (let i = 0; i < n; i++) { pane(x0 + i * w + 5, 553, w - 10, 190); pane(x0 + i * w + 5, 792, w - 10, 215); } c.fillStyle = '#8d9396'; c.fillRect(x0, 748, x1 - x0, 38); };

const westFront = () => facade(1552, 1021, (c, pane) => {
  cladding(c, 1552, 1021); windowRow(c, pane, 60, 1500, 7, UPPER); shopRow(c, pane, 30, 1540, 9);
  c.fillStyle = '#c6c8c8'; c.fillRect(0, ...[BAND[0], 1552, BAND[1] - BAND[0]]);
  signText(c, 'DARMSTADT', 760, 232, 104, 'rgba(205,216,222,.42)');
  c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 8; signText(c, 'Bürger- und Ordnungsamt', 640, 344, 92, '#ffffff'); c.shadowBlur = 0;
});
const eastFront = () => facade(1037, 1021, (c, pane) => {
  cladding(c, 1037, 1021); windowRow(c, pane, 27, 597, 3, UPPER); shopRow(c, pane, 7, 617, 4);
  PANELS.concat(PANELS).slice(0, 12).forEach((color, i) => { c.fillStyle = color; c.fillRect(658 + (i % 3) * 112, 120 + Math.floor(i / 3) * 144, 106, 138); });
  c.shadowColor = 'rgba(30,24,16,.95)'; c.shadowBlur = 10; signText(c, 'LUISEN', 825, 446, 82, '#fffdf6'); signText(c, 'CENTER', 825, 528, 82, '#fffdf6'); c.shadowBlur = 0;
  c.fillStyle = '#22282b'; c.fillRect(650, 716, 350, 305); for (let i = 0; i < 4; i++) pane(662 + i * 84, 760, 74, 255);
});
const towerGlass = () => facade(512, 512, (c, pane) => { c.fillStyle = '#3a454b'; c.fillRect(0, 0, 512, 512); for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) pane(x * 64 + 3, y * 64 + 3, 58, 58); });

function frontPlane(parts, material, [a, b]) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]); const [nx, nz] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  // Kuzeyden bakan için sol uç doğudadır; düzlem kendi yönüyle doğru okunur
  parts.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, nx, nz).add(material, new THREE.PlaneGeometry(l, FRONT.height).translate(0, FRONT.height / 2, 0.16));
  return l;
}

function centre(lit) {
  const parts = new Parts(); const [west, east, glass] = [westFront(), eastFront(), towerGlass()]; lit.push(west, east, glass);
  const [metal, dark] = [std(0xa9acad, 0.5, { metalness: 0.3 }), std(0x33393c, 0.5)];
  for (const [side, material] of [['west', west], ['east', east]]) {
    const l = frontPlane(parts, material, FRONT[side]);
    parts.box(metal, l + 0.3, 0.35, 0.9, 0, FRONT.height, 0.2).box(metal, l - 1.5, 2.2, 0.3, 0, FRONT.height + 1.1, -4);
    // Kat çizgileri renkli camın önünden geçmez
    const ledge = side === 'east' ? 10.6 : l;
    for (const y of [8.2, 10.9]) parts.box(metal, ledge, 0.18, 0.5, (ledge - l) / 2, y, 0.35);
    if (side === 'east') parts.box(dark, 7, 0.22, 3.4, l / 2 - 3.6, 5.3, 1.8);
  }
  parts.frame.identity().setPosition(FRONT.tower[0], 0, FRONT.tower[1]);
  parts.add(glass, new THREE.CylinderGeometry(3.45, 3.45, 16.8, 28, 1, true).translate(0, 8.4, 0)).add(metal, new THREE.CylinderGeometry(3.6, 3.6, 0.5, 28).translate(0, 17, 0));
  return parts.build();
}

// Ludwigsmonument ("Langer Ludwig"), 39,15 m: kırmızı kumtaşı kaide ve sütun, gezinti balkonu, bronz heykel
function monument([x, z]) {
  const rock = (w, h, course) => { const map = textTexture(w, h, (c) => { c.fillStyle = '#80594c'; c.fillRect(0, 0, w, h); speckle(c, w, h, 150, 0.07); stones(c, w, h, course); }); map.wrapS = map.wrapT = THREE.RepeatWrapping; return map; };
  const wrap = rock(512, 512, 64); wrap.repeat.set(3, 9);
  const [stone, drum, bronze, iron] = [std(0xffffff, 0.9, { map: rock(512, 512, 72) }), std(0xffffff, 0.9, { map: wrap }), std(0x55695f, 0.6, { metalness: 0.35 }), std(0x23282a, 0.5)];
  const parts = new Parts(); parts.at(x, 0, z, 0.205, 0.979);
  for (const [w, h, y] of [[11.8, 0.3, 0.15], [10.6, 0.3, 0.45], [9.4, 0.3, 0.75], [7.2, 0.7, 1.25], [6.2, 5.2, 4.2], [6.8, 0.35, 6.9], [7.2, 0.35, 7.25], [5.6, 0.6, 7.7]]) parts.box(stone, w, h, w, 0, y, 0);
  for (const turn of [0, 1, 2, 3]) parts.add(stone, new THREE.BoxGeometry(4.2, 3.2, 0.12).translate(0, 4.3, 3.14).rotateY((turn * Math.PI) / 2));
  parts.add(drum, new THREE.LatheGeometry([[2.6, 8], [2.6, 8.5], [2.25, 8.9], [2.12, 9.3], [2.1, 14], [1.78, 28.2], [1.95, 28.5], [1.95, 28.8], [2.3, 29.4], [2.7, 29.6]].map(([r, y]) => new THREE.Vector2(r, y)), 20));
  parts.box(stone, 5.5, 0.5, 5.5, 0, 29.8, 0);
  for (const s of [-1, 1]) for (const y of [30.5, 30.85, 31.15]) parts.box(iron, 5.3, 0.05, 0.05, 0, y, s * 2.6).box(iron, 0.05, 0.05, 5.3, s * 2.6, y, 0);
  parts.add(stone, new THREE.CylinderGeometry(1.45, 1.55, 3.7, 20).translate(0, 31.9, 0)).add(stone, new THREE.CylinderGeometry(1.75, 1.5, 0.35, 20).translate(0, 33.8, 0));
  // Heykel: uzun paltolu ayakta kişi
  const coat = [[0.95, 0], [0.88, 0.5], [0.72, 1.6], [0.62, 2.5], [0.74, 3.3], [0.7, 3.8], [0.3, 4.15], [0.24, 4.3]].map(([r, y]) => new THREE.Vector2(r, y));
  parts.add(bronze, new THREE.LatheGeometry(coat, 14).scale(1, 1, 0.78).translate(0, 34, 0)).add(bronze, new THREE.SphereGeometry(0.4, 14, 10).scale(0.9, 1.1, 1).translate(0, 38.68, 0));
  for (const s of [-1, 1]) parts.add(bronze, new THREE.CapsuleGeometry(0.2, 1.3, 4, 8).rotateZ(s * 0.22).rotateX(s > 0 ? -0.7 : -0.1).translate(s * 0.82, 36.9, s > 0 ? 0.35 : 0.05));
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.tube(iron, 0.09, 4.2, sx * 5, 0.3, sz * 5).add(iron, new THREE.SphereGeometry(0.28, 10, 8).translate(sx * 5, 4.7, sz * 5));
  return parts.build();
}

// Yuvarlak bekleme köşkü: cam duvar, ince dikmeler, beyaz çadır biçimli çatı
export function roundShelter(parts, m, [x, z, nx, nz]) {
  const R = 2.25;
  parts.at(x, 0.02, z, nx, nz);
  parts.add(m.clear, new THREE.CylinderGeometry(R, R, 1.9, 28, 1, true, 0.75, Math.PI * 2 - 1.5).translate(0, 1.25, 0));
  for (let i = 0; i < 9; i++) { const a = 0.75 + (i / 8) * (Math.PI * 2 - 1.5); parts.tube(m.steel, 0.045, 2.75, Math.sin(a) * R, 0, Math.cos(a) * R, 6); }
  parts.add(m.frame, new THREE.CylinderGeometry(R + 0.55, R + 0.55, 0.16, 32).translate(0, 2.8, 0)).add(m.canvas, new THREE.ConeGeometry(R + 0.45, 0.85, 32).translate(0, 3.3, 0));
  parts.tube(m.steel, 0.05, 0.7, 0, 3.6, 0, 6).box(m.wood, 2.6, 0.07, 0.42, 0, 0.5, -R + 0.75).box(m.steel, 0.07, 0.48, 0.3, -0.9, 0.25, -R + 0.75).box(m.steel, 0.07, 0.48, 0.3, 0.9, 0.25, -R + 0.75);
  parts.box(m.light, 1.6, 0.03, 0.12, 0, 2.7, 0);
}

function fountains(parts, m, spots) {
  spots.forEach(([x, z]) => {
    parts.frame.makeTranslation(x, 0, z);
    const ring = (r0, r1, h) => new THREE.LatheGeometry([[r0, 0], [r1, 0], [r1, h], [r0, h], [r0, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 40);
    parts.add(m.basin, ring(5.1, 5.75, 0.62)).add(m.water, new THREE.CircleGeometry(5.12, 40).rotateX(-Math.PI / 2).translate(0, 0.45, 0));
    parts.add(m.basin, new THREE.LatheGeometry([[1.1, 0.1], [0.7, 0.5], [0.55, 1.6], [0.9, 2.05], [2.3, 2.5], [2.45, 2.68], [2.2, 2.7], [0, 2.58]].map(([r, y]) => new THREE.Vector2(r, y)), 32));
    parts.add(m.water, new THREE.CircleGeometry(2.2, 32).rotateX(-Math.PI / 2).translate(0, 2.66, 0));
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; parts.add(m.spray, new THREE.PlaneGeometry(0.16, 2.2).rotateY(a).translate(Math.sin(a) * 2.5, 1.55, Math.cos(a) * 2.5)); }
  });
}

function parasols(parts, m, spots) {
  spots.forEach(([x, z], i) => {
    parts.frame.makeTranslation(x, 0, z);
    parts.tube(m.iron, 0.035, 2.7, 0, 0, 0, 6).add(i % 5 === 4 ? m.red : m.canvas, new THREE.ConeGeometry(1.7, 0.62, 8).translate(0, 2.6, 0)).tube(m.iron, 0.42, 0.04, 0, 0.72, 0, 14).tube(m.iron, 0.28, 0.04, 0, 0, 0, 10);
    for (const a of [0.4, 2.5, 4.6]) { const [sx, sz] = [Math.sin(a) * 0.95, Math.cos(a) * 0.95]; parts.box(m.wood, 0.42, 0.05, 0.42, sx, 0.45, sz).box(m.wood, 0.42, 0.42, 0.05, sx * 1.2, 0.7, sz * 1.2).tube(m.iron, 0.03, 0.45, sx, 0, sz, 5); }
  });
}

export function buildLuisenplatz({ fountains: basins, parasols: tables, lines }, spot, lit) {
  const m = {
    basin: std(0x7f7a74), iron: std(0x3a3f42, 0.5), canvas: std(CREAM, 0.8, { side: THREE.DoubleSide }), red: std(0xa03a32, 0.8, { side: THREE.DoubleSide }), wood: std(0x7a5534, 0.7),
    water: std(0x2c4a52, 0.08), spray: std(0xe6f1f4, 0.2, { transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
  };
  const parts = new Parts(); fountains(parts, m, basins); parasols(parts, m, tables);
  const white = new Batch({}); lines.forEach((line) => ribbon(white, line, 0, 0.2, 0.012));
  const paint = new THREE.Mesh(white.build(), decal({ color: 0xc9c9c4, roughness: 0.8 })); paint.receiveShadow = true;
  const group = parts.build(); group.add(paint, centre(lit), monument(spot));
  return group;
}
