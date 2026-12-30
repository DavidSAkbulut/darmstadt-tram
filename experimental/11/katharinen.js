// Linie 11 haritasında Katharinenstraße: js/world/katharinen.js'teki durağın kuzeye kaymış hâli ile önündeki meydan (yerleşimi: tools/line11_square.py)
import * as THREE from 'three';
import { FONT, textTexture } from '../../js/world/text.js';
import { Parts } from '../../js/world/parts.js';
import { stripes } from '../../js/world/quarter.js';

const NAME = 'Katharinenstraße';
const DECK = 0.25; // peron yüksekliği
const GROUND = 0.02;
const PAINT_Y = 0.03;
const BENCHES = Object.freeze([[149, 5297.6, 0, 1], [158, 5296, 0, 1], [150.5, 5314.3, 0, -1], [158.8, 5315.4, 0, -1], [163.2, 5326.2, 1, 0], [179.6, 5272, -1, 0]]);
const BOLLARDS = Object.freeze([...Array.from({ length: 5 }, (_, i) => [178.9 - i * 0.1, 5268 + i * 3]), ...Array.from({ length: 4 }, (_, i) => [169.3 - i * 0.1, 5264 + i * 3])]);
const ZEBRAS = Object.freeze([[174, 5287.5, 0, 1], [172.2, 5321, 0, 1]]); // Heidelberger Landstraße'nin iki yanı
const ROAD = 6; // caddenin eni, metre
const std = (color, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

// Noktalı cam: beyaz benekler, üstte mavi, göz hizasında turuncu şerit
const dotted = () => textTexture(512, 512, (c, w, h) => {
  c.fillStyle = 'rgba(176,200,198,.2)'; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(214,226,222,.78)';
  for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) { c.beginPath(); c.arc((x + 0.5 + (y % 2) / 2) * (w / 30), (y + 0.5) * (h / 30), 5.6, 0, 7); c.fill(); }
  c.fillStyle = '#1c2c8c'; c.fillRect(0, h * 0.02, w, h * 0.04);
  c.fillStyle = '#e2532a'; c.fillRect(0, h * 0.4, w, h * 0.075);
});

const timetable = () => textTexture(384, 384, (c, w, h) => {
  c.fillStyle = '#dfe3e0'; c.fillRect(0, 0, w, h); c.fillStyle = '#d9b679'; c.fillRect(18, 190, w - 36, 176);
  c.fillStyle = '#f7f7f4'; c.fillRect(18, 18, 168, 158); c.fillRect(200, 18, 166, 158);
  c.fillStyle = '#28324a'; c.font = `700 24px ${FONT}`; c.fillText('Katharinenstr.', 28, 46); c.fillText('Linien 1 7 8 11', 208, 46);
  c.fillStyle = '#8c939c'; for (let i = 0; i < 9; i++) { c.fillRect(28, 62 + i * 12, 146, 4); c.fillRect(208, 62 + i * 12, 146, 4); }
  c.strokeStyle = '#b84b2c'; c.lineWidth = 5; c.beginPath(); c.moveTo(40, 330); c.lineTo(150, 270); c.lineTo(230, 300); c.lineTo(350, 215); c.stroke();
  c.strokeStyle = '#3c6fa8'; c.beginPath(); c.moveTo(60, 215); c.lineTo(180, 290); c.lineTo(330, 345); c.stroke();
});

const arrowSign = () => textTexture(512, 380, (c, w, h) => {
  c.fillStyle = '#f2c21a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#1b1b1b'; c.lineWidth = 9; c.strokeRect(10, 10, w - 20, h - 20);
  c.fillStyle = '#1b1b1b'; c.font = `700 74px ${FONT}`; c.fillText('Frankfurt', 48, 112);
  c.fillRect(330, 176, 96, 22); c.beginPath(); c.moveTo(478, 187); c.lineTo(408, 132); c.lineTo(408, 242); c.fill();
  c.fillStyle = '#fff'; c.fillRect(40, 266, 330, 78); c.fillStyle = '#1b1b1b'; c.font = `700 58px ${FONT}`; c.fillText('DA-Stadtmitte', 52, 325);
});

const poster = () => textTexture(512, 256, (c, w, h) => {
  [['#d8d2c4', '#8b2f2a', 'Kerb Eberstadt'], ['#24476b', '#f1e6c8', 'Konzert'], ['#e8c14a', '#2d2a26', 'Flohmarkt'], ['#5e7d4f', '#f4f1e6', 'Burg Frankenstein']].forEach(([back, ink, text], i) => {
    c.fillStyle = back; c.fillRect((i * w) / 4 + 3, 6, w / 4 - 6, h - 12); c.fillStyle = ink; c.font = `700 19px ${FONT}`; c.textAlign = 'center';
    text.split(' ').forEach((word, k) => c.fillText(word, ((i + 0.5) * w) / 4, 70 + k * 26)); c.fillRect((i * w) / 4 + 24, 140, w / 4 - 48, 70);
  });
});

function materials() {
  const map = dotted();
  return {
    grey: std(0x8b9095, 0.45, 0.5), dark: std(0x4c5156, 0.5, 0.4), wood: std(0x7c4a35, 0.7), white: std(0xe6e4dc, 0.8), red: std(0x9c5a48, 0.85), stone: std(0xb7b4aa, 0.85),
    teal: std(0x2b8d80, 0.45), blue: std(0x1c2c8c, 0.4), signal: std(0xc9241f, 0.5), steel: std(0x9a9ea1, 0.4, 0.6), concrete: std(0xb3b0a8, 0.95),
    glass: new THREE.MeshStandardMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.15 }),
    info: new THREE.MeshStandardMaterial({ map: timetable(), roughness: 0.4, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 }),
    arrow: std(0xffffff, 0.5), posters: std(0xffffff, 0.8),
    light: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xeaf1ff, emissiveIntensity: 0 }),
  };
}

const pane = (parts, m, w, h, x, y, z, turn = 0) => parts.add(m.glass, new THREE.PlaneGeometry(w, h).rotateY(turn).translate(x, y, z));

// Gri çerçeveli durak evi; önü açık, arkası ve yanları noktalı camdır
function shelter(parts, m, [x, z, nx, nz, length, width], base, hasBench) {
  const [half, depth, bays] = [length / 2, Math.min(width, 2.4), Math.round(length / 1.6)];
  parts.at(x, base, z, nx, nz);
  parts.box(m.grey, length + 0.7, 0.1, depth + 0.9, 0, 2.62, 0.1).box(m.dark, length + 0.72, 0.05, depth + 0.92, 0, 2.69, 0.1).box(m.dark, length, 0.14, 0.1, 0, 2.5, -depth / 2);
  for (let i = 0; i <= bays; i++) parts.box(m.grey, 0.1, 2.58, 0.1, -half + (length * i) / bays, 1.29, -depth / 2);
  for (const s of [-1, 0, 1]) parts.box(m.grey, 0.1, 2.58, 0.1, s * half, 1.29, depth / 2);
  for (let i = 0; i < bays; i++) pane(parts, m, length / bays - 0.12, 2, -half + (length * (i + 0.5)) / bays, 1.36, -depth / 2);
  for (const s of [-1, 1]) pane(parts, m, depth - 0.12, 2, s * half, 1.36, 0, Math.PI / 2);
  parts.box(m.light, length * 0.7, 0.03, 0.08, 0, 2.55, 0);
  if (!hasBench) return;
  parts.box(m.wood, length * 0.36, 0.05, 0.42, length * 0.2, 0.46, -depth / 2 + 0.42).box(m.wood, length * 0.36, 0.3, 0.05, length * 0.2, 0.82, -depth / 2 + 0.2);
  for (const s of [-0.9, 0.9]) parts.box(m.grey, 0.07, 0.44, 0.36, length * 0.2 + s * length * 0.16, 0.22, -depth / 2 + 0.42);
  parts.box(m.grey, 1.44, 1.3, 0.08, -length * 0.16, 1.55, -depth / 2 + 0.1);
  parts.add(m.info, new THREE.PlaneGeometry(1.32, 1.18).translate(-length * 0.16, 1.55, -depth / 2 + 0.15));
}

function bikeStands(parts, m, [x, z, nx, nz, length], base) {
  parts.at(x, base, z, nx, nz);
  for (let i = 0; i < 5; i++) parts.add(m.steel, new THREE.TorusGeometry(0.36, 0.028, 6, 14, Math.PI).rotateY(Math.PI / 2).translate((i - 2) * (length / 5.4), 0.45, 0.1));
  for (let i = 0; i < 5; i++) for (const s of [-0.36, 0.36]) parts.tube(m.steel, 0.028, 0.46, (i - 2) * (length / 5.4), 0, 0.1 + s, 6);
}

// Andreaskreuz: yaya geçidinde tramvayın önceliği
function cross(parts, m, [x, z, nx]) {
  parts.at(x, 0, z, nx, 0).tube(m.steel, 0.06, 3.1, 0, 0, 0);
  for (const s of [-1, 1]) {
    const arm = (material, long, at) => parts.add(material, new THREE.BoxGeometry(0.2, long, 0.03).translate(0, at, 0).rotateZ(s * 0.62).translate(0, 2.1, 0.08 + s * 0.012));
    arm(m.white, 0.66, 0); arm(m.signal, 0.34, 0.5); arm(m.signal, 0.34, -0.5);
  }
}

// Meydandaki bank: yönü (nx, nz) oturanın baktığı yöndür
function bench(parts, m, [x, z, nx, nz]) {
  parts.at(x, GROUND, z, nx, nz).box(m.wood, 1.9, 0.06, 0.46, 0, 0.46, 0).box(m.wood, 1.9, 0.34, 0.05, 0, 0.8, -0.24);
  for (const s of [-0.75, 0.75]) parts.box(m.dark, 0.07, 0.46, 0.42, s, 0.23, 0).box(m.dark, 0.07, 0.6, 0.05, s, 0.62, -0.27);
}

// Yaya geçidi: caddeyi (along yönünde) kesen beyaz çubuklar
function zebra(parts, paint, [x, z, dx, dz], wide) {
  parts.at(x, 0, z, dx, dz);
  const n = Math.floor(wide / 1);
  for (let i = 0; i < n; i++) parts.box(paint, 0.5, 0.012, 3.2, i - (n - 1) / 2, PAINT_Y, 0);
}

function platforms(parts, m) {
  // Bilet otomatı ve elektrik dolapları doğu peronunda, durak evinin güneyindedir
  parts.at(192.9, DECK, 5259.6, -1, 0).box(m.teal, 0.75, 1.75, 0.6, 0, 1, 0).box(m.grey, 0.77, 0.4, 0.62, 0, 0.2, 0).box(m.blue, 0.8, 0.14, 0.66, 0, 1.94, 0).box(m.dark, 0.4, 0.5, 0.03, 0, 1.35, 0.31);
  parts.at(192.7, DECK, 5262, -1, 0).box(m.concrete, 1.15, 1.35, 0.55, 0, 0.68, 0).box(m.stone, 1.22, 0.07, 0.62, 0, 1.38, 0);
  [[182.3, 5266], [193, 5250]].forEach(([x, z]) => parts.at(x, DECK, z, 1, 0).tube(m.steel, 0.2, 0.75, 0, 0.05, 0, 14).tube(m.dark, 0.17, 0.02, 0, 0.8, 0, 14));
  [[184.8, 5224.6, -1], [193, 5225, 1]].forEach((c) => cross(parts, m, c)); // araba geçidinin iki yanı
}

function square(parts, m) {
  BENCHES.forEach((b) => bench(parts, m, b));
  parts.at(150, GROUND, 5295.4, 0, 1).tube(m.posters, 0.62, 2.7, 0, 0.3, 0, 28).tube(m.concrete, 0.68, 0.3, 0, 0, 0, 28).tube(m.concrete, 0.72, 0.16, 0, 3, 0, 28); // afiş sütunu
  // Kiliseye giden yolun başındaki ilan panosu
  parts.at(157, 0, 5255.6, 0.98, -0.18).box(m.steel, 0.07, 2.1, 0.07, -0.85, 1.05, 0).box(m.steel, 0.07, 2.1, 0.07, 0.85, 1.05, 0).box(m.steel, 1.78, 1.2, 0.08, 0, 1.5, 0);
  parts.add(m.posters, new THREE.PlaneGeometry(1.6, 1.02).translate(0, 1.5, 0.06));
  // Yön levhası, kuzeyden gelen sürücüye bakar
  parts.at(168.6, GROUND, 5277.5, 0.1, -0.99).tube(m.steel, 0.06, 2.2, -0.45, 0, 0).tube(m.steel, 0.06, 2.2, 0.45, 0, 0).box(m.steel, 1.62, 1.22, 0.04, 0, 2.4, 0);
  parts.add(m.arrow, new THREE.PlaneGeometry(1.6, 1.2).translate(0, 2.4, 0.03));
  // Cadde ile meydan arasındaki babalar
  BOLLARDS.forEach(([x, z]) => parts.at(x, GROUND, z, 1, 0).tube(m.dark, 0.075, 0.85, 0, 0, 0, 10).tube(m.steel, 0.08, 0.05, 0, 0.85, 0, 10));
  // Çimli ray ile sokak arasındaki beton taşlar
  for (let i = 0; i < 15; i++) parts.at(190.6 - i * 0.085, 0, 5323 + i * 1.9, 1, 0.045).add(m.concrete, new THREE.CylinderGeometry(0.3, 0.42, 0.24, 6).scale(0.8, 1, 1.35).translate(0, 0.12, 0));
}

export function buildKatharinen(map, paths) {
  const [parts, m] = [new Parts(), materials()];
  m.arrow.map = arrowSign(); m.posters.map = poster(); m.info.emissiveMap = m.info.map;
  map.shelters.filter((s) => s[6] === 4).forEach((s) => shelter(parts, m, s, DECK, true));
  const [x, z, nx, nz, ...size] = map.bikes;
  const bikes = [x, z, -nx, -nz, ...size];
  shelter(parts, m, bikes, 0.02, false); bikeStands(parts, m, bikes, 0.02);
  platforms(parts, m); square(parts, m);
  const paint = { white: std(0xd8d8d4, 0.7), red: std(0x8c4a3e, 0.8) }; // şeritlerin dokusu yoktur, kutularla aynı malzemede birleşmez
  ZEBRAS.forEach((at) => zebra(parts, m.white, at, ROAD));
  for (const key of ['1out', '1back']) stripes(parts, paint, paths[key], map.routes[key].stops.find((s) => s.name === NAME), DECK);
  return { group: parts.build(), setLamps(level) { m.light.emissiveIntensity = level * 5; m.info.emissiveIntensity = level * 0.35; } };
}
