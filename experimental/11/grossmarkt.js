// Pfungstädter Straße'nin Eberstädter Straße'ye döndüğü köşedeki büyük süpermarket: üst kat koyu ve açık gri levha, altı açık otopark,
// yuvarlak köşenin üstünde geri çekilmiş tambur, kuzeyde kırmızı direkli camlı rampa. Sokak görüntülerine göre; marka adı ve logo yoktur.
import * as THREE from 'three';
import { FONT, textTexture } from '../../js/world/text.js';
import { Parts } from '../../js/world/parts.js';
import { edges, flat, inset, outward, std } from '../../js/world/masonry.js';

export const RING = Object.freeze([[-1679.4, 6399.3], [-1659.6, 6403.8], [-1611.9, 6414.4], [-1595.1, 6417.8], [-1591.9, 6418.9], [-1588.2, 6421.3], [-1585.8, 6423.7], [-1583.8, 6427.7], [-1582.6, 6432.1], [-1581.9, 6436.9], [-1581.8, 6441.4],
  [-1582, 6445.6], [-1582.8, 6449.9], [-1584.2, 6454.2], [-1586.4, 6457.9], [-1589, 6461.5], [-1608.7, 6480.6], [-1630.3, 6501.6], [-1657.1, 6528.2], [-1705.8, 6480.2], [-1705.8, 6475.8], [-1723.5, 6457.7], [-1701.7, 6433.4], [-1695, 6421.8], [-1691.5, 6423.8]]);
const STREET = Object.freeze({ from: [-1589, 6461.5], to: [-1657.1, 6528.2], n: [0.7, 0.714] }); // Eberstädter Straße cephesi
const RAMP = Object.freeze({ from: [-1666, 6402.3], to: [-1597, 6417.4], n: [0.214, -0.977] }); // Pfungstädter Straße cephesi
export const SIGN = Object.freeze({ at: [-1582.5, 6432.4], n: [0.97, -0.242] });
const DRUM = Object.freeze({ x: -1604, z: 6438, r: 18.5, h: 13.6 });
const [FLOOR, EAVES, OUT] = [3.7, 10.6, 0.08]; // metre: üst katın altı, saçak, levhanın gövdeden çıkıntısı
const PANEL = Object.freeze([4.2, 1.3]);
const BAYS = Object.freeze([['dark', 0, 15], ['light', 15, 39], ['dark', 39, 56], ['light', 56, 80], ['dark', 80, 95.3]]); // sokak cephesindeki levhalar

const panels = (tone) => {
  const map = textTexture(256, 128, (c, w, h) => { c.fillStyle = tone; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(0, 0, w, 3); c.fillRect(0, 0, 2, h); c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(0, 4, w, 20); });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return std(0xffffff, 0.55, { map, metalness: 0.2 });
};
const glassMap = () => {
  const map = textTexture(256, 256, (c, w, h) => { c.fillStyle = '#5b7484'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,240,205,.32)'; c.fillRect(0, h * 0.55, w, h * 0.45); c.fillStyle = '#20262b'; for (let i = 0; i < 4; i++) { c.fillRect(i * 64, 0, 4, h); c.fillRect(0, i * 64, w, 4); } });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
};
const signMap = () => textTexture(512, 512, (c, w, h) => {
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c4231c'; c.lineWidth = 22; c.strokeRect(24, 24, w - 48, h - 48);
  c.strokeStyle = '#c4231c'; c.lineWidth = 20; c.lineJoin = 'round'; c.beginPath(); c.moveTo(130, 130); c.lineTo(175, 130); c.lineTo(212, 270); c.lineTo(362, 270); c.lineTo(390, 165); c.lineTo(186, 165); c.stroke();
  c.fillStyle = '#c4231c'; for (const x of [235, 340]) { c.beginPath(); c.arc(x, 312, 21, 0, 7); c.fill(); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 74px ${FONT}`; c.fillText('Supermarkt', w / 2, 408, w - 90);
});

function materials() {
  const lit = (map, level) => std(0xffffff, 0.5, { map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: level });
  return { dark: panels('#59626a'), light: panels('#c9cdcf'), body: std(0x9ba0a3), roof: std(0xb9b8b1), inside: std(0x26292c), concrete: std(0xb4b4ae, 0.9), red: std(0xc4231c, 0.5), steel: std(0x757d84, 0.4, { metalness: 0.5 }), glass: lit(glassMap(), 0.05), sign: lit(signMap(), 0.06) };
}

// Duvar yüzeyi; doku metre ölçüsündedir
function sheet(w, h, [u, v] = PANEL) {
  const g = new THREE.PlaneGeometry(w, h); const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / u, (uv.getY(i) * h) / v);
  return g;
}

// Cephenin s0–s1 metreleri arasının ortasına gelir
function onSide(parts, { from, to, n }, s0, s1) {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]); const mid = (s0 + s1) / 2 / long;
  return parts.at(from[0] + (to[0] - from[0]) * mid, 0, from[1] + (to[1] - from[1]) * mid, ...n);
}

function body(parts, m, ring) {
  parts.frame.identity();
  parts.add(m.body, flat(ring, EAVES - FLOOR).translate(0, FLOOR, 0)).add(m.roof, flat(inset(ring, 0.6), 0.1).translate(0, EAVES, 0)).add(m.inside, flat(inset(ring, 5), FLOOR));
  parts.add(m.light, new THREE.CylinderGeometry(DRUM.r, DRUM.r, DRUM.h - EAVES, 40, 1).translate(DRUM.x, (DRUM.h + EAVES) / 2, DRUM.z));
  // Yuvarlak köşe koyu, arka cepheler açık gridir
  edges(ring).filter((e) => e.x > -1597 && e.l < 8).forEach((e) => parts.at(e.x, 0, e.z, e.nx, e.nz).add(m.dark, sheet(e.l + 0.1, EAVES - FLOOR + 0.3).translate(0, (EAVES + FLOOR) / 2 + 0.15, OUT)));
  edges(ring).filter((e) => e.nx < -0.3 && e.l > 5).forEach((e) => parts.at(e.x, 0, e.z, e.nx, e.nz).add(m.light, sheet(e.l, EAVES).translate(0, EAVES / 2, OUT)));
}

function street(parts, m) {
  BAYS.forEach(([tone, a, b]) => onSide(parts, STREET, a, b).add(m[tone], sheet(b - a, EAVES - FLOOR + (tone === 'dark' ? 0.5 : 0)).translate(0, (EAVES + FLOOR) / 2 + (tone === 'dark' ? 0.25 : 0), tone === 'dark' ? OUT * 2 : OUT)));
  onSide(parts, STREET, 0, 95).box(m.concrete, 95, 0.35, 1.7, 0, FLOOR, 0.85).box(m.steel, 95, 0.06, 0.06, 0, FLOOR + 1.2, 1.6);
  for (let s = 1; s < 95; s += 2) onSide(parts, STREET, s, s).box(m.steel, 0.05, 1.05, 0.05, 0, FLOOR + 0.67, 1.6);
  for (let s = 4; s < 95; s += 8.6) onSide(parts, STREET, s, s).box(m.concrete, 0.55, FLOOR, 0.55, 0, FLOOR / 2, -0.5);
}

function ramp(parts, m) {
  onSide(parts, RAMP, 0, 70.6).add(m.dark, sheet(70.6, 2.3).translate(0, EAVES - 1, OUT * 2)).add(m.glass, sheet(58, 4.6, [6, 6]).translate(0, FLOOR + 3.2, OUT)).box(m.concrete, 58, 1.1, 0.2, 0, FLOOR + 0.35, 0.1);
  for (const s of [14, 32, 50]) onSide(parts, RAMP, s, s).box(m.red, 0.7, EAVES - 2.1, 0.5, 0, (EAVES - 2.1) / 2, 0.3);
  for (const s of [2.5, 68]) onSide(parts, RAMP, s, s).add(m.dark, sheet(5, EAVES).translate(0, EAVES / 2, OUT * 2));
}

export function buildGrossmarkt() {
  const [parts, m] = [new Parts(), materials()];
  body(parts, m, outward(RING)); street(parts, m); ramp(parts, m);
  parts.at(SIGN.at[0], 0, SIGN.at[1], ...SIGN.n).box(m.steel, 5.2, 5.2, 0.2, 0, 7.6, 0.3).add(m.sign, new THREE.PlaneGeometry(5, 5).translate(0, 7.6, 0.42));
  for (const s of [-6, 0, 6]) parts.at(SIGN.at[0] - 0.2, 0, SIGN.at[1] + 6 + s, 1, 0).add(m.glass, sheet(5.4, 3, [3, 3]).translate(0, 1.6, 0.4)); // giriş
  return { group: parts.build(), setLamps(level) { m.sign.emissiveIntensity = 0.06 + level * 0.8; m.glass.emissiveIntensity = 0.05 + level * 0.6; } };
}
