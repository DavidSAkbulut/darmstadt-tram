// Pfungstadt Bahnhof'un çevresi: kırmızı tuğlalı peronlar, otobüs durakları, bisiklet sundurması, tek katlı süpermarket ve çam sırası.
// Sokak görüntülerine göre kurulur (Eylül 2020, Temmuz 2023). Yerler haritanın metre koordinatlarındadır; marka adı kullanılmaz.
import * as THREE from 'three';
import { FONT, textTexture } from '../../js/world/text.js';
import { Parts } from '../../js/world/parts.js';
import { inset, outward, std } from '../../js/world/masonry.js';
import { buildPines } from '../../js/world/pines.js';

const DECK = 0.25; // peron yüksekliği
const GROUND = 0.02;
const AREA = Object.freeze({ x0: -2490, x1: -2375, z0: 7265, z1: 7345 });
const EAST = Object.freeze([0.951, -0.309]); // otobüs adası ile rayların doğrultusu
const SOUTH = Object.freeze([0.309, 0.951]);
const NORTH = Object.freeze(SOUTH.map((v) => -v));
const BUS_STOPS = Object.freeze([[-2430, 7314.8], [-2452, 7325.3]]); // adanın iki yarısının ortası
const SHED = Object.freeze({ x: -2421.4, z: 7300, long: 20, deep: 2.1 });
const STREET = Object.freeze({ from: [-2470, 7355.8], to: [-2409, 7328.6] }); // Eberstädter Straße'nin ekseni
const ASIDE = Object.freeze({ walk: [3.35, 5.7], fence: 6.4, pines: [9.6, 14.4] }); // eksenden güneye uzaklık, metre
const PINE_ROW = Object.freeze({ from: 2, to: 44, step: 4.7 });
const LANTERNS = Object.freeze([[-2440.5, 7317.4], [-2420.6, 7310.6], [-2463, 7328.6], [-2404, 7301], [-2447, 7343.8], [-2425, 7334.4]]);
const PLANTERS = Object.freeze([[-2477, 7343], [-2480, 7332], [-2483, 7320]]);
const MARKET = Object.freeze({ east: { x: -2486.3, z: 7325.2, n: [0.958, -0.286], long: 17.4 }, wing: { x: -2487.9, z: 7346.1, n: [0.956, -0.294], long: 14.4 }, street: { x: -2505.5, z: 7362, n: [0.405, 0.914], long: 42.6 } });
const BIKE_COLORS = Object.freeze([0x9b2226, 0x1f4e79, 0x2d2f33, 0x4f7d3a]);
const BRICK_TILE = 1.6; // metre

const along = ([x, z], [dx, dz], s) => [x + dx * s, z + dz * s];

const brick = () => {
  const map = textTexture(512, 512, (c, w) => {
    c.fillStyle = '#6f5a50'; c.fillRect(0, 0, w, w);
    const tones = ['#a0563f', '#b0644a', '#8f4a38', '#a96b52', '#96553f'];
    for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) { c.fillStyle = tones[(x * 7 + y * 3 + 14) % 5]; c.fillRect(x * 64 + (y % 2) * 32 + 1.5, y * 32 + 1.5, 61, 29); }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
};
const busSign = () => textTexture(256, 384, (c, w) => {
  c.fillStyle = '#f4f5f2'; c.fillRect(0, 0, w, 384); c.fillStyle = '#1d7a3a'; c.beginPath(); c.arc(w / 2, 108, 92, 0, 7); c.fill();
  c.fillStyle = '#f6cf1f'; c.beginPath(); c.arc(w / 2, 108, 74, 0, 7); c.fill(); c.fillStyle = '#1d7a3a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 112px ${FONT}`; c.fillText('H', w / 2, 114);
  c.fillStyle = '#1e283a'; c.font = `700 36px ${FONT}`; c.fillText('Pfungstadt', w / 2, 248); c.fillText('Bahnhof', w / 2, 292); c.font = `500 26px ${FONT}`; c.fillText('Bus · Tram', w / 2, 344);
});
const marketSign = () => textTexture(1024, 256, (c, w, h) => {
  c.fillStyle = '#c4231c'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.fillRect(0, h - 34, w, 12);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 150px ${FONT}`; c.fillText('Supermarkt', w / 2, 112);
});
const shopWindow = () => textTexture(1024, 256, (c, w, h) => {
  c.fillStyle = '#39444c'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(255,232,190,.4)'; c.fillRect(i * 171 + 8, 10, 155, h - 20); for (let k = 0; k < 14; k++) { c.fillStyle = ['#c96f3a', '#5e8c4a', '#d8bf4a', '#7b8794'][(i + k) % 4]; c.fillRect(i * 171 + 16 + (k % 7) * 20, 130 + Math.floor(k / 7) * 50, 15, 34); } }
});

function materials() {
  const lit = (map) => std(0xffffff, 0.6, { map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.05 });
  return {
    brick: std(0xffffff, 0.9, { map: brick() }), guide: std(0xe2e0d8, 0.85), steel: std(0x3a4046, 0.5, { metalness: 0.5 }), roof: std(0x4b5157, 0.6), plinth: std(0x6f7376), concrete: std(0x8d8f8c, 0.9), rubber: std(0x17181a, 0.9),
    glass: std(0xb9cdd2, 0.15, { transparent: true, opacity: 0.32, side: THREE.DoubleSide }), mesh: std(0x2f6b45, 0.8, { transparent: true, opacity: 0.38, side: THREE.DoubleSide }), poster: std(0xb3261e, 0.6), wood: std(0x7a5a3c, 0.9), teal: std(0x12707a, 0.6),
    lamp: std(0xf3efe2, 0.4, { emissive: 0xffe2b0, emissiveIntensity: 0 }), sign: lit(busSign()), market: lit(marketSign()), window: lit(shopWindow()), bikes: BIKE_COLORS.map((c) => std(c, 0.5, { metalness: 0.3 })),
  };
}

// Düz tuğla yüzey; doku her yerde aynı ölçektedir
function paved(ring, y) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, y, 0);
  const { position, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (position.getX(i) * EAST[0] + position.getZ(i) * EAST[1]) / BRICK_TILE, (position.getX(i) * SOUTH[0] + position.getZ(i) * SOUTH[1]) / BRICK_TILE);
  return g;
}

const isHere = ([ring]) => ring.every(([x, z]) => x > AREA.x0 && x < AREA.x1 && z > AREA.z0 && z < AREA.z1);

function decks(parts, m, platforms) {
  platforms.filter(isHere).forEach(([ring]) => { parts.frame.identity(); parts.add(m.brick, paved(inset(outward(ring), 0.28), DECK + 0.012)); });
  // Görme engelliler için iki açık renkli şerit, adanın otobüse bakan kenarı boyunca
  BUS_STOPS.forEach(([x, z]) => [2.45, 1.9].forEach((off) => { parts.at(...[along([x, z], NORTH, off)].flatMap(([a, b]) => [a, DECK, b]), ...NORTH).box(m.guide, 18, 0.006, 0.3, 0, 0.017, 0); }));
}

function shelter(parts, m, [x, z]) {
  parts.at(x, DECK, z, ...NORTH).box(m.roof, 7.4, 0.14, 1.9, 0, 2.5, 0.2);
  for (const s of [-3.4, -1.13, 1.13, 3.4]) parts.box(m.steel, 0.09, 2.5, 0.12, s, 1.25, -0.6);
  parts.box(m.glass, 6.9, 1.9, 0.02, 0, 1.25, -0.6).box(m.glass, 0.02, 1.9, 1.2, -3.4, 1.25, 0).box(m.poster, 0.08, 1.75, 1.15, 3.42, 1.25, 0);
  parts.box(m.wood, 3.4, 0.06, 0.4, 0, 0.5, -0.3).box(m.steel, 0.08, 0.5, 0.3, -1.4, 0.25, -0.3).box(m.steel, 0.08, 0.5, 0.3, 1.4, 0.25, -0.3);
  const [sx, sz] = along(along([x, z], EAST, 6), NORTH, 1.3);
  parts.at(sx, DECK, sz, ...EAST).tube(m.steel, 0.045, 3, 0, 0, 0);
  for (const turn of [0, Math.PI]) parts.add(m.sign, new THREE.PlaneGeometry(0.62, 0.93).translate(0, 2.62, 0.055).rotateY(turn));
  parts.at(...along([x, z], EAST, 4.7).flatMap((v, i) => (i ? [DECK, v] : [v])), ...NORTH).tube(m.steel, 0.21, 0.85, 0, 0, 0, 14);
}

function bicycle(parts, m, [x, z], paint) {
  parts.at(x, GROUND, z, ...EAST);
  for (const s of [-0.52, 0.52]) parts.add(m.rubber, new THREE.TorusGeometry(0.33, 0.028, 5, 14).rotateY(Math.PI / 2).translate(0, 0.35, s));
  parts.box(paint, 0.04, 0.04, 0.62, 0, 0.8, 0.05).box(paint, 0.04, 0.5, 0.04, 0, 0.6, -0.24).box(paint, 0.04, 0.55, 0.04, 0, 0.66, 0.42).box(paint, 0.04, 0.04, 0.6, 0, 0.42, -0.12);
  parts.box(m.rubber, 0.14, 0.06, 0.26, 0, 0.92, -0.26).box(m.steel, 0.52, 0.035, 0.035, 0, 1.0, 0.44);
}

function bikeShed(parts, m) {
  const { x, z, long, deep } = SHED;
  parts.at(x, GROUND, z, ...SOUTH).box(m.roof, long + 0.6, 0.1, deep + 0.5, 0, 2.3, 0).box(m.concrete, long, 0.05, deep, 0, 0.02, 0);
  for (let i = 0; i <= 8; i++) parts.box(m.steel, 0.08, 2.3, 0.08, (i / 8 - 0.5) * long, 1.15, -deep / 2);
  parts.box(m.glass, long, 1.7, 0.02, 0, 1.15, -deep / 2);
  for (let i = 0; i < 15; i++) if (i % 5 !== 3) bicycle(parts, m, along([x, z], EAST, -long / 2 + 1 + i * 1.28), m.bikes[(i * 3) % BIKE_COLORS.length]);
}

function market(parts, m) {
  const { east, wing, street } = MARKET;
  for (const w of [east, wing, street]) parts.at(w.x, 0, w.z, ...w.n).box(m.plinth, w.long, 0.45, 0.12, 0, 0.22, 0.05).box(m.plinth, w.long, 0.16, 0.3, 0, 4.42, 0.02);
  // Tabela gar tarafından ve caddeden okunur
  parts.at(east.x, 0, east.z, ...east.n).add(m.market, new THREE.PlaneGeometry(8.4, 2.1).translate(0, 3.05, 0.09));
  parts.at(wing.x, 0, wing.z, ...wing.n).add(m.window, new THREE.PlaneGeometry(9, 2.3).translate(0, 1.65, 0.09));
  parts.at(street.x, 0, street.z, ...street.n).add(m.window, new THREE.PlaneGeometry(14, 2.7).translate(6, 1.5, 0.09)).add(m.market, new THREE.PlaneGeometry(5.6, 1.4).translate(-8, 3.2, 0.09));
  parts.box(m.roof, 15, 0.18, 2.2, 6, 3.1, 1.1).box(m.steel, 0.12, 3, 0.12, -1.1, 1.5, 2).box(m.steel, 0.12, 3, 0.12, 13.1, 1.5, 2);
}

const streetAt = (s, off) => {
  const { from, to } = STREET; const long = Math.hypot(to[0] - from[0], to[1] - from[1]); const d = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  return [from[0] + d[0] * s - d[1] * off, from[1] + d[1] * s + d[0] * off];
};
const streetLong = Math.hypot(STREET.to[0] - STREET.from[0], STREET.to[1] - STREET.from[1]);

function southSide(parts, m) {
  const [near, far] = ASIDE.walk;
  parts.frame.identity(); parts.add(m.brick, paved(outward([streetAt(0, near), streetAt(streetLong, near), streetAt(streetLong, far), streetAt(0, far)]), GROUND + 0.02));
  const [a, b] = [streetAt(0, 0), streetAt(1, 0)]; const n = [-(b[1] - a[1]), b[0] - a[0]];
  for (let s = 0; s < streetLong - 3; s += 3) { const [x, z] = streetAt(s + 1.5, ASIDE.fence); parts.at(x, 0, z, ...n).box(m.mesh, 3, 1.8, 0.02, 0, 0.95, 0).box(m.steel, 0.06, 1.95, 0.06, -1.5, 0.97, 0); }
}

function lantern(parts, m, [x, z]) {
  parts.at(x, GROUND, z, 0, 1).tube(m.steel, 0.07, 4.1, 0, 0, 0).tube(m.lamp, 0.17, 0.5, 0, 4.1, 0, 12).tube(m.steel, 0.46, 0.06, 0, 4.62, 0, 18);
}

const pineSpots = () => ASIDE.pines.flatMap((off, row) => Array.from({ length: Math.floor((PINE_ROW.to - PINE_ROW.from) / PINE_ROW.step) }, (_, i) => streetAt(PINE_ROW.from + (i + row / 2) * PINE_ROW.step, off)));
const hasTree = (map) => ([x, z]) => map.trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < 1.2);

export function buildPfungstadt(map) {
  const [parts, m] = [new Parts(), materials()];
  decks(parts, m, map.platforms); BUS_STOPS.forEach((at) => shelter(parts, m, at)); bikeShed(parts, m); market(parts, m); southSide(parts, m);
  LANTERNS.forEach((at) => lantern(parts, m, at));
  PLANTERS.filter(hasTree(map)).forEach(([x, z]) => parts.at(x, 0, z, 0, 1).add(m.concrete, new THREE.CylinderGeometry(1.35, 1.35, 0.46, 8, 1, true).translate(0, 0.23, 0)).add(m.concrete, new THREE.RingGeometry(0.9, 1.35, 8).rotateX(-Math.PI / 2).translate(0, 0.46, 0)));
  const group = parts.build(); group.add(buildPines(pineSpots()));
  return { group, setLamps(level) { m.lamp.emissiveIntensity = level * 5; [m.sign, m.market, m.window].forEach((x) => { x.emissiveIntensity = 0.05 + level * 0.75; }); } };
}
