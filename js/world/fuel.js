import * as THREE from 'three';
import { edges, flat, outward, std } from './masonry.js';
import { Parts } from './parts.js';
import { FONT, textTexture } from './text.js';

// Berliner Allee yakınındaki benzin istasyonu: saçak, pompalar, market, bayraklar, fiyat direği. Marka adı ve logo kullanılmaz.
const BLUE = '#0b5fb8';
const [CEILING, RIM] = [4.6, 1]; // metre: saçağın alt yüzü, mavi kuşağın yüksekliği
const TOWARDS_ROAD = [0.2, 0.98];
const ISLANDS = [[-5.5, -9], [5.5, -9], [-5.5, 0], [5.5, 0], [-3, 9.5]]; // saçak ortasına göre: yana, yola doğru
const PRICES = [['Super E10', '1,72'], ['Super', '1,78'], ['Diesel', '1,65']];
const FLAGS = [BLUE, '#f4f6f8', BLUE, '#7bb52b'];
const THEME = Object.freeze({ fascia: BLUE, stripe: '#5fb4ee', ink: '#fff', board: BLUE, pump: BLUE, shop: BLUE, white: 0xe6e9ea, title: ['Tankstelle', 'Shop · Bistro'] });

const lit = (map, side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.08, roughness: 0.5, side });

const fasciaMap = ({ fascia, stripe, ink, title }) => textTexture(1024, 80, (c) => {
  c.fillStyle = fascia; c.fillRect(0, 0, 1024, 80); c.fillStyle = stripe; c.fillRect(0, 60, 1024, 8);
  c.fillStyle = ink; c.font = `600 40px ${FONT}`; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillText(title[0], 300, 32); c.fillText(title[1], 780, 32);
});
const priceMap = ({ board }) => textTexture(256, 640, (c) => {
  c.fillStyle = board; c.fillRect(0, 0, 256, 640); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.font = `600 40px ${FONT}`; c.fillText('Tankstelle', 128, 60);
  PRICES.forEach(([name, price], i) => {
    const y = 120 + i * 140;
    c.fillStyle = '#fff'; c.font = `500 28px ${FONT}`; c.fillText(name, 128, y + 20); c.fillStyle = '#10151b'; c.fillRect(24, y + 42, 208, 74);
    c.fillStyle = '#ffd23c'; c.font = `600 58px ${FONT}`; c.fillText(price, 118, y + 82); c.font = `600 28px ${FONT}`; c.fillText('9', 202, y + 64);
  });
  c.fillStyle = '#fff'; c.font = `500 30px ${FONT}`; c.fillText('24 Stunden', 128, 590);
});
const pumpMap = ({ pump }) => textTexture(128, 256, (c) => {
  c.fillStyle = pump; c.fillRect(0, 0, 128, 256); c.fillStyle = '#eef2f5'; c.fillRect(8, 10, 112, 84); c.fillStyle = '#141a20'; c.fillRect(18, 20, 92, 34); c.fillStyle = '#9fe0a0'; c.font = `600 24px ${FONT}`; c.fillText('0,00 €', 30, 46);
  ['#1d1d1d', '#1f8a4c', '#d8a313', '#1d1d1d'].forEach((color, i) => { c.fillStyle = color; c.fillRect(14 + i * 27, 108, 20, 46); });
});
const shopMap = ({ shop: tone }) => textTexture(1024, 256, (c) => {
  c.fillStyle = '#e4e8ea'; c.fillRect(0, 0, 1024, 256); c.fillStyle = tone; c.fillRect(0, 0, 1024, 52); c.fillStyle = '#fff'; c.font = `600 36px ${FONT}`; c.textBaseline = 'middle'; c.fillText('Shop', 60, 27); c.fillText('Backwaren · Kaffee', 480, 27);
  for (let i = 0; i < 8; i++) { const x = 20 + i * 124; c.fillStyle = '#3a4650'; c.fillRect(x, 70, 114, 170); c.fillStyle = 'rgba(255,226,170,.55)'; c.fillRect(x + 6, 76, 102, 70); for (let k = 0; k < 12; k++) { c.fillStyle = ['#c8452f', '#e2b93b', '#4f8f4a', '#d9d9d9'][(i + k) % 4]; c.fillRect(x + 8 + (k % 6) * 17, 156 + Math.floor(k / 6) * 34, 13, 24); } }
});


function sheet(w, h, u) {
  const g = new THREE.PlaneGeometry(w, h); const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * u);
  return g;
}

export function canopy(parts, m, ring) {
  parts.frame.identity(); parts.add(m.white, flat(ring, RIM - 0.1).translate(0, CEILING, 0));
  edges(ring).forEach(({ x, z, l, nx, nz }) => parts.at(x, 0, z, nx, nz).add(m.fascia, sheet(l + 0.1, RIM, l > 9 ? 1 : l / 20).translate(0, CEILING + RIM / 2, 0.05)));
}

export function island(parts, m) {
  parts.box(m.kerb, 6, 0.16, 1.1, 0, 0.08, 0).box(m.white, 0.42, CEILING, 0.42, 0, CEILING / 2, 0).box(m.lamp, 3.2, 0.05, 0.5, 0, CEILING - 0.03, 0);
  for (const s of [-1, 1]) {
    parts.box(m.blue, 1.05, 1.62, 0.5, s * 1.6, 0.97, 0);
    for (const turn of [0, Math.PI]) parts.add(m.pump, new THREE.PlaneGeometry(1, 1.6).translate(0, 0.97, 0.26).rotateY(turn).translate(s * 1.6, 0, 0));
    parts.tube(m.steel, 0.05, 1, s * 2.75, 0.1, 0, 8);
  }
}

export function shop(parts, m, ring, [ax, az] = [0, 1]) {
  parts.frame.identity(); parts.add(m.wall, flat(ring, 4.3));
  const front = edges(ring).filter((e) => e.l > 9).sort((a, b) => b.nx * ax + b.nz * az - a.nx * ax - a.nz * az)[0]; // yola bakan uzun cephe
  parts.at(front.x, 0, front.z, front.nx, front.nz).add(m.shop, new THREE.PlaneGeometry(front.l - 0.6, 4).translate(0, 2.05, 0.05));
}

function roadside(parts, m, corner) {
  FLAGS.forEach((_, i) => {
    parts.at(corner[0] - 1.5 + i * 2.2, 0, corner[1] + 1.4 - i * 0.44, ...TOWARDS_ROAD).tube(m.steel, 0.05, 7.4, 0, 0, 0, 8);
    const cloth = new THREE.PlaneGeometry(1.15, 3.8, 6, 1).translate(0.62, 5.3, 0); const p = cloth.attributes.position;
    for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 4 + i) * 0.13);
    cloth.computeVertexNormals(); parts.add(m.flags[i], cloth);
  });
  parts.at(corner[0] - 7, 0, corner[1] + 2.4, -0.98, 0.2).box(m.blue, 1.9, 5.2, 0.36, 0, 2.6, 0);
  for (const turn of [0, Math.PI]) parts.add(m.price, new THREE.PlaneGeometry(1.8, 4.5).translate(0, 2.8, 0.2).rotateY(turn));
}

export function materials(theme = THEME) {
  const m = {
    white: std(theme.white, 0.6), wall: std(0xd5d9db), kerb: std(0x9a9a96), blue: std(new THREE.Color(theme.pump), 0.5), steel: std(0xb8bec4, 0.4, { metalness: 0.6 }),
    lamp: std(0xffffff, 0.5, { emissive: 0xf4f8ff, emissiveIntensity: 0.1 }), fascia: lit(fasciaMap(theme)), price: lit(priceMap(theme)), pump: lit(pumpMap(theme)), shop: lit(shopMap(theme)),
    flags: FLAGS.map((color) => std(color, 0.9, { side: THREE.DoubleSide })),
  };
  m.fascia.map.wrapS = THREE.RepeatWrapping;
  return m;
}

export const glow = (m, level) => { [m.fascia, m.price, m.pump, m.shop].forEach((x) => { x.emissiveIntensity = 0.08 + level * 0.8; }); m.lamp.emissiveIntensity = 0.1 + level * 4; };

export function buildFuel({ canopy: roof, shop: walls }) {
  const m = materials();
  const [ring, parts] = [outward(roof), new Parts()];
  const centre = [0, 1].map((k) => (Math.min(...ring.map((p) => p[k])) + Math.max(...ring.map((p) => p[k]))) / 2);
  const [nx, nz] = TOWARDS_ROAD;
  canopy(parts, m, ring);
  ISLANDS.forEach(([side, ahead]) => { parts.at(centre[0] - 2 + nz * side + nx * ahead, 0, centre[1] - nx * side + nz * ahead, nx, nz); island(parts, m); });
  shop(parts, m, outward(walls));
  roadside(parts, m, ring.reduce((a, b) => (b[1] > a[1] ? b : a)));
  return { group: parts.build(), setLamps(level) { glow(m, level); } };
}
